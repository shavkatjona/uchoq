import { Matrix4, Quaternion, Vector3 } from 'three';
import { PLANES, type Plane } from '../planes';
import { guide, meet } from './missile';
import { Flares, type Flare } from './flares';
import { AB_GATE, clamp, type Flight } from './flight';
import { Gun, type Ball } from './gun';

/** Missiles as a real F-35A carries them: four led by radar in the bays, two that see heat on the wings. Presses of flares, and what is added before each act. */
export const DUEL = { radar: 4, heat: 2, flares: 8, more: { radar: 2, heat: 1, flares: 4 } } as const;
export type Prey = 'you' | 'mate' | 'plane';
type Kind = { turn: number; wary: number; patience: number; after: Prey; ace?: boolean };
/** The other side in each act: how hard they turn (g), how often they see a missile in time, how steadily they hold on, and whom they are after */
const FIGHTS: Kind[][] = [
  [{ turn: 4, wary: 0.5, patience: 3.2, after: 'plane' }],
  [{ turn: 5, wary: 0.6, patience: 2.6, after: 'mate' }, { turn: 4.6, wary: 0.7, patience: 2.8, after: 'you' }],
  [{ turn: 5, wary: 0.75, patience: 2.6, after: 'you' }, { turn: 5.8, wary: 0.95, patience: 2.1, after: 'plane', ace: true }],
];
export const FOES = FIGHTS.reduce((n, l) => n + l.length, 0);
/** The seekers see this far, metres, and this far from the nose, radians; so many seconds until they hold on */
const EYES = { radar: { far: 9000, cone: 0.62, hold: 1.5 }, heat: { far: 4500, cone: 0.8, hold: 1.0 } };
export const CONE = (kind: Arm) => EYES[kind].cone;
export type Arm = 'radar' | 'heat';
/** A radar missile waits for the doors, is pushed down and falls clear before its motor lights; the other leaves its rail at once. Seconds. */
const DOORS = 0.35, FALL = 0.45;
/** Seconds the partner can shake off the jet on his tail, and seconds of fire the passenger plane can take */
const CHASED = 60, TOUGH = 85;
/** The passenger plane circles: how wide, how fast */
const ROUND = 5500, CRUISE = 160;
/** Gun: worth firing within so many metres, and how near a round has to pass */
export const REACH = 1300; const HIT = 8, G = 9.81;
/** A missile of each kind, kg: rounded from what is published for those a real F-35A carries */
const WEIGHS = { radar: 160, heat: 85 };
/** Seconds a missile's motor burns, as it is drawn too */
export const BURNS = 4.2;
/** Missiles: motor and fins, seconds they fly, how near they have to come. The player's are the better ones. */
const OURS = { push: 165, burn: BURNS, most: 45, late: 0.15, life: 15, fuse: 15 }, THEIRS = { push: 105, burn: BURNS, most: 30, late: 0.42, life: 13, fuse: 13 };
/** Too slow to follow anybody any more, m/s: it gives up */
const SPENT = 190;
/** The player's missile is hard to fool: a flare draws it only so often, more often when it was let go from too far */
const FOOLED = [0.35, 0.8];
/** A flare draws a missile while it is this young and this near */
const HOT = 4, LURE = 2000;
/** Seconds one of their rounds is followed */
const SHELL = 1.9;

/** Seconds from the handle until the parachute streams out of the seat. Real seats take one to three, by height and speed. */
export const CHUTE = 1.5;
/** Points: for a jet, for the ace, for hitting the ace the first time, more for the gun, for the partner saved from the one on his tail */
export const WORTH = { jet: 100, ace: 300, luck: 100, gun: 50, saved: 100 } as const;
/** What has just been done, in words for the middle of the screen */
export type Feat = { text: string; more: string; points: number };
type By = 'missile' | 'gun' | 'mate' | 'ground';

export type Shot = { at: Vector3; way: Vector3; /** The load it pulls, m/s2 */ pull: Vector3; speed: number; age: number; after: Flare | null; /** The jet it was fired at; none: the player */ foe: Foe | null; tried: boolean; /** Whether it follows flares, decided when it sees the first */ easy: boolean | null; kind: Arm; /** Let go by the player */ own: boolean; /** Its motor burns or has burnt; before that it falls */ lit: boolean; side: number; fall: Vector3; /** Let go from where it could not miss */ sure: boolean };
export interface Foe {
  pos: Vector3; vel: Vector3; quat: Quaternion; up: Vector3; load: number;
  /** 1 whole, 0 lost; then it falls */
  life: number; falling: number; gone: boolean;
  /** The wing it lost when it was shot down: 1 the right one, -1 the left one, 0 none */
  shorn: number;
  turn: number; wary: number; patience: number; after: Prey; ace: boolean; passed: boolean;
  decoys: Flares; firing: boolean; burst: number; aimed: number; wait: number; weave: number; side: number; rested: boolean; roll: number;
  /** How fast it rolls now, and how far its nose stands above its path, radians */
  spin: number; tilt: number;
}
/** What happened, for sound and pictures */
export type Event = 'hit' | 'kill' | 'air' | 'launch' | 'wreck' | 'struck' | 'doors' | 'drop' | 'lit' | 'pass';
type Body = { pos: Vector3; vel: Vector3; quat: Quaternion };

const UP = new Vector3(0, 1, 0), F16 = PLANES.f16.flight;

/**
 * A story in three acts. A passenger plane, Humo bir, calls for help: a stranger flies beside it. The player and the partner,
 * Burgut, drive him off; then two come, one of them on Burgut's tail; then the ace, Quzg'un, goes for the plane itself.
 * All of them fly by the same rules as a real jet does: they bank first and then pull, lose speed in hard turns, turn into an
 * attacker, break away from a missile and throw flares. Whoever is hit comes down on a parachute.
 */
export class Duel extends Gun {
  phase: 'fight' | 'done' | 'lost' = 'fight';
  why: 'shot' | 'hit' | 'plane' = 'hit';
  readonly foes: Foe[] = [];
  readonly missiles: Shot[] = [];
  /** The boxes are under the tail. */
  readonly decoys = new Flares([0.8, -0.85, 3.4]);
  /** Rounds that the others have fired */
  readonly shells: Ball[] = [];
  /** Jets of an earlier act that are still on their way down */
  readonly wrecks: Foe[] = [];
  /** The player's own jet once it is lost: it burns and falls like the others */
  fate: Foe | null = null;
  /** Only the player's falling jet is there, and no fight */
  solo = false;
  /** Which fight, from 0. Also the place from which it can be taken up again. */
  mark = 0;
  downed = 0; time = 0;
  /** Shot down by the player, and of these with the gun */
  mine = 0; gunned = 0;
  /** Missiles still aboard, and how far each of the two bays stands open, left then right */
  readonly left = { radar: 0, heat: 0 }; readonly bays = [0, 0];
  get missilesLeft() { return this.left.radar + this.left.heat; }
  /** The missile that would leave now */
  chosen: Arm = 'radar';
  /** The partner, and what he does: at the player's side, beside the plane, chased, hunting, or gone */
  mate!: Foe; role: 'wing' | 'guard' | 'chased' | 'hunt' | 'out' = 'wing';
  /** How near the partner is to being hit, 0 to 1 */
  peril = 0;
  /** What has happened, for the radio */
  /** Seconds in the last act without a missile */
  private dry = 0;
  told = { awake: false, saved: false, mine: false, luck: false };
  readonly plane = { pos: new Vector3(), vel: new Vector3(), quat: new Quaternion(), health: 1, shotAt: false };
  readonly chutes: { at: Vector3; move: Vector3; age: number }[] = [];
  private act = 0; private readonly centre = new Vector3(); private round = 0; private alone = false;
  /** The player's own jet: 1 whole, 0 lost */
  health = 1;
  /** How badly the nose, the left wing, the right wing and the tail are torn, 0 to 1 */
  readonly torn = [0, 0, 0, 0];
  /** The jet in the frame, and how far the seeker has got with it, 0 to 1 */
  target: Foe | null = null; lock = 0;
  thrown = 0;
  private rest = 0; private news = 0;
  /** Seconds of flying too fast to turn, with a jet far off the nose */
  private wide = 0;
  /** Seconds it has hung on its nose, too slow for the stick to turn it any better; past 3 it is said, until the speed is back */
  private hung = 0;
  /** Points of this fight, and what was there when each act began: whoever takes an act up again goes on from there */
  points = 0; private readonly bank = [0, 0, 0];
  /** Fresh deeds, which whoever shows them takes out */
  readonly feats: Feat[] = [];

  constructor(ground: (x: number, z: number) => number, random: () => number = Math.random) { super(ground, random); }

  get flares() { return [this.decoys.list, this.mate.decoys.list, ...this.foes.map((e) => e.decoys.list)]; }
  get lastAct() { return this.mark === FIGHTS.length - 1; }
  /** Seconds the partner still has */
  get mateLeft() { return Math.ceil((1 - this.peril) * CHASED); }
  get alive() { return this.foes.filter((e) => e.life > 0); }

  start(f: Flight, gun: Plane['gun'], from = 0) {
    f.startInAir(2600, 245, 0.9);
    this.arm(gun);
    this.phase = 'fight'; this.mine = this.gunned = 0; this.mark = from; this.points = from ? this.bank[from] : 0; this.feats.length = 0; this.downed = FIGHTS.slice(0, from).reduce((n, l) => n + l.length, 0);
    this.fate = null; this.solo = false; this.wide = this.hung = 0; this.time = this.lock = this.rest = this.news = this.thrown = 0; this.health = 1; this.torn.fill(0); this.sore.left = 0; this.sore.seen.fill(false); if (!from) this.hits = 0; this.target = null;
    this.left.radar = DUEL.radar; this.left.heat = DUEL.heat; this.bays.fill(0); this.chosen = 'radar'; this.decoys.reset(DUEL.flares);
    this.missiles.length = this.shells.length = this.chutes.length = this.foes.length = this.wrecks.length = 0;
    // The partner stays lost if he was lost before this act.
    if (from < 2) this.alone = false;
    this.told = { awake: false, saved: false, mine: false, luck: false }; this.peril = this.dry = 0; this.role = this.alone ? 'out' : 'wing';
    this.mate = this.jet({ turn: 6, wary: 1, patience: 9, after: 'you' }, this.slot(f, new Vector3()), f.vel.clone()); this.mate.quat.copy(f.quat); this.mate.decoys.reset(9);
    if (this.alone) { this.mate.life = 0; this.mate.gone = true; }
    this.plane.health = 1; this.circle(f, 7000);
    this.enter(f);
  }

  /** The plane crosses so far ahead and circles round the place of the fight. */
  private circle(f: Flight, far: number) {
    const c = this.course(f), right = this.aside.set(-c.z, 0, c.x), at = this.plane.pos.copy(f.pos).addScaledVector(c, far).addScaledVector(right, -900);
    this.centre.copy(at).addScaledVector(c, -ROUND * 0.8).addScaledVector(right, ROUND * 0.6); this.round = Math.atan2(at.z - this.centre.z, at.x - this.centre.x);
    let top = -Infinity; for (let i = 0; i < 24; i++) top = Math.max(top, this.ground(this.centre.x + ROUND * Math.cos(i * Math.PI / 12), this.centre.z + ROUND * Math.sin(i * Math.PI / 12)));
    this.centre.y = Math.max(top + 700, f.pos.y + 150); this.cruise(0);
  }

  private course(f: Flight) { const c = this.dir.copy(f.vel).setY(0); if (c.lengthSq() < 1) c.set(0, 0, -1); return c.normalize(); }

  /** The partner's place: to the right, a little behind and below */
  private slot(f: Flight, out: Vector3) {
    // To the right and behind on the leader's path. He does not swing round with his leader's wings: half of a bank is enough.
    const way = this.gap.copy(f.vel).normalize(), up = this.aside.copy(UP).applyQuaternion(f.quat).add(UP); if (up.lengthSq() < 0.1) up.copy(UP);
    const right = up.cross(way).negate(); if (right.lengthSq() < 0.01) right.set(1, 0, 0).applyQuaternion(f.quat); right.normalize();
    return out.copy(f.pos).addScaledVector(right, 42).addScaledVector(way, -38).addScaledVector(UP, -4);
  }

  private jet(kind: Kind, pos: Vector3, vel: Vector3): Foe {
    return { ...kind, ace: !!kind.ace, passed: false, pos, vel, quat: new Quaternion(), up: UP.clone(), load: 1, life: 1, falling: 0, gone: false, shorn: 0,
      decoys: new Flares([0.6, -0.7, 5], this.random), firing: false, burst: 0, aimed: 0, wait: 9, weave: this.random() * 6, side: 0, rested: false, roll: 0, spin: 0, tilt: 0 };
  }

  private cruise(dt: number) {
    const p = this.plane; this.round += CRUISE / ROUND * dt;
    const x = Math.cos(this.round), z = Math.sin(this.round);
    p.pos.set(this.centre.x + x * ROUND, this.centre.y - (1 - p.health) * 250, this.centre.z + z * ROUND); p.vel.set(-z * CRUISE, 0, x * CRUISE);
    // It banks into its circle: the right wing points at the middle.
    // So big a machine is never nailed to the air: half a metre up and down, half a degree of lean, by judgement, as in meet.ts.
    const t = this.round * ROUND / CRUISE, lean = 0.006 * Math.sin(t * 0.52) + 0.004 * Math.sin(t * 0.91 + 2); p.pos.y += 0.45 * Math.sin(t * 0.45) + 0.15 * Math.sin(t * 0.83 + 1);
    const back = this.want.copy(p.vel).negate().normalize(), right = this.aside.set(-x, -0.42 + lean, -z).normalize();
    p.quat.setFromRotationMatrix(this.basis.makeBasis(right, this.lift.crossVectors(back, right), back));
  }

  /** The first one flies beside the plane, the others come from ahead, seven kilometres away; the ace starts beyond the plane. */
  private enter(f: Flight) {
    this.wrecks.push(...this.foes.filter((e) => !e.gone)); this.foes.length = 0; this.act = 0;
    // A chase may have drawn the fight thirty kilometres away from the plane, and nobody would be back in time to save it. Too far off to be seen,
    // it is brought closer: ten kilometres are left to fly.
    if (this.mark && this.plane.pos.distanceTo(f.pos) > 13000) this.circle(f, 10000);
    const c = this.course(f).clone();
    FIGHTS[this.mark].forEach((kind, i) => {
      const side = (i ? -1 : 1) * (900 + this.random() * 500), far = 6800 + i * 600;
      const pos = new Vector3(f.pos.x + c.x * far - c.z * side, 0, f.pos.z + c.z * far + c.x * side), vel = c.clone().multiplyScalar(-245);
      if (kind.after === 'plane') {
        if (this.mark === 0) { pos.copy(this.beside(new Vector3())); vel.copy(this.plane.vel); }
        else { vel.copy(this.plane.pos).sub(f.pos).setY(0).normalize(); pos.copy(this.plane.pos).addScaledVector(vel, 5200); vel.multiplyScalar(-265); }
      }
      pos.y = Math.max(this.ground(pos.x, pos.z) + 900, kind.after === 'plane' ? this.plane.pos.y : clamp(f.pos.y, 1500, 6000) + 250 + i * 300);
      const e = this.jet(kind, pos, vel); e.wait = 9 + i * 5; e.decoys.reset(kind.ace ? 3 : 4); this.foes.push(e);
    });
  }

  private beside(out: Vector3) { return out.set(-70, 6, 25).applyQuaternion(this.plane.quat).add(this.plane.pos); }

  /**
   * Where the ring stands beside the jet: a round fired now meets the jet when the ring lies on it. That is the place the round
   * reaches after the time it needs to get to where the jet will be, less the way the jet covers meanwhile.
   */
  lead(f: Flight, e: Foe, out: Vector3) {
    let t = 0, far = 0;
    // A jet that pulls bends away from the straight line while the round is under way: at 6 g that is ten metres in half a second.
    const bent = (s: number) => this.to.addScaledVector(e.up, e.load * G * s * s / 2).setY(this.to.y - G * s * s / 2);
    for (let i = 0; i < 4; i++) { this.to.copy(e.pos).addScaledVector(e.vel, t); far = bent(t).distanceTo(f.pos); t = this.takes(f, far); }
    this.to.set(0, 0, 0); bent(t); return this.aim(f, far, out).addScaledVector(e.vel, -t).sub(this.to);
  }

  /** With the gun in reach: radians from the ring to the jet, to the right and up as the pilot sees it. Null when there is nothing to aim at */
  miss(f: Flight, out: { right: number; up: number }) {
    const e = this.target;
    if (!e || !this.rounds || e.pos.distanceTo(f.pos) > REACH) return null;
    const ring = this.lead(f, e, this.step); return this.apart(f, ring, this.to.copy(e.pos), out);
  }

  onTarget(f: Flight) {
    const e = this.target;
    return !!e && this.rounds > 0 && e.pos.distanceTo(f.pos) < REACH && this.lead(f, e, this.step).distanceTo(e.pos) < 10;
  }

  /** How near a missile has to be let go: too near, near enough to be sure, as far as it reaches. Two that fly towards each other meet sooner. */
  zone(f: Flight, e: Foe, kind: Arm = this.chosen) {
    this.to.copy(e.pos).sub(f.pos); const far = this.to.length(), closing = -this.step.copy(e.vel).sub(f.vel).dot(this.to) / Math.max(far, 1);
    const most = kind === 'radar' ? clamp(4300 + closing * 5.5, 2500, 8500) : clamp(2100 + closing * 2.4, 1200, 3800);
    return { least: kind === 'radar' ? 700 : 350, sure: most * 0.58, most, far };
  }

  /** Nobody shoots at a stranger who only flies beside passengers */
  get waiting() { return this.mark === 0 && !this.told.awake; }

  /** Whether the seeker holds and the jet is within reach */
  ready(f: Flight) {
    if (this.waiting || !this.target || this.lock < 1 || !this.left[this.chosen] || this.missiles.some((m) => m.own && !m.lit)) return false;
    const z = this.zone(f, this.target); return z.far > z.least && z.far < z.most;
  }

  /** Lets a missile go at the jet that the seeker holds */
  launch(f: Flight) {
    if (this.phase !== 'fight' || !this.ready(f)) return false;
    const kind = this.chosen, side = this.left[kind] % 2 ? -1 : 1, z = this.zone(f, this.target!);
    this.left[kind]--;
    this.missiles.push({ pull: new Vector3(), at: new Vector3(), way: new Vector3(0, 0, -1).applyQuaternion(f.quat), speed: f.speed, age: kind === 'radar' ? -DOORS : 0, after: null, foe: this.target, tried: false, easy: null, kind, own: true, lit: false, side, fall: new Vector3(), sure: z.far < z.sure });
    this.hang(this.missiles[this.missiles.length - 1], f);
    return true;
  }

  /** Where a missile hangs: in its bay under the belly, or on the rail near the wing's tip */
  private hang(m: Shot, f: Flight) {
    m.at.fromArray(m.kind === 'radar' ? BAY : RAIL); m.at.x *= m.side; m.at.applyQuaternion(f.quat).add(f.pos);
    m.way.set(0, 0, -1).applyQuaternion(f.quat); m.fall.copy(f.vel);
  }

  /** Seconds until the player's last missile meets its jet; null without one */
  get meets() {
    let t: number | null = null;
    for (const m of this.missiles) if (m.own && m.lit && m.foe && !m.after) { const to = this.to.copy(m.foe.pos).sub(m.at), d = to.length(); t = d / Math.max(200, m.speed * 1.05 - m.foe.vel.dot(to) / Math.max(d, 1)); }
    return t;
  }

  flare(f: Flight) { return this.phase === 'fight' && this.decoys.throw(f); }

  /** The missile that is nearest to the player and still after them */
  threat(f: Flight) {
    let near: Shot | null = null, far = Infinity;
    for (const m of this.missiles) { const d = m.at.distanceTo(f.pos); if (!m.foe && !m.after && d < far) { near = m; far = d; } }
    return near && { missile: near, far };
  }

  /** Somebody's radar holds the player: a missile may follow */
  get spiked() { return this.phase === 'fight' && this.alive.some((e) => e.aimed > 0.5); }

  /** The jet that sits behind the player and points at them */
  behind(f: Flight) {
    return this.alive.find((e) => {
      if (e.after !== 'you') return false;
      const to = this.to.copy(f.pos).sub(e.pos), far = to.length();
      return far < 2600 && to.dot(e.vel) > far * e.vel.length() * 0.94 && to.dot(f.vel) > far * f.speed * 0.3;
    }) ?? null;
  }

  update(dt: number, f: Flight, fire: boolean, onShot: () => void, on: (what: Event, at: Vector3) => void) {
    if (this.phase !== 'fight') return;
    this.time += dt; this.news = Math.max(0, this.news - dt); this.sore.left = Math.max(0, this.sore.left - dt);
    // Above about 450 knots the circle only grows. Said after three seconds, and until the jet is slower than 390 or points at the other one.
    const e = this.target, off = e ? this.to.copy(e.pos).sub(f.pos).angleTo(f.vel) : 0;
    this.hung = f.indicated < 130 && f.alpha > 0.35 || this.hung >= 3 && f.indicated < 155 ? Math.min(this.hung + dt, 6) : Math.max(0, this.hung >= 3 ? 0 : this.hung - dt);
    this.wide = !e || this.waiting || off < 0.35 || f.indicated < 200 ? 0 : f.indicated > 231 && off > 0.5 || this.wide >= 3 ? this.wide + dt : Math.max(0, this.wide - dt);
    this.shoot(dt, f, fire, onShot);
    this.thrown = this.decoys.update(dt, f);
    // Small steps, so that turns are the same at any frame rate
    const n = Math.max(1, Math.ceil(dt / 0.034));
    this.act += dt; this.cruise(dt); this.tell(dt, f);
    for (const e of this.foes) {
      for (let i = 0; i < n; i++) this.fly(e, dt / n, f, on);
      e.decoys.update(dt, e);
      const far = e.pos.distanceTo(f.pos); if (e.life > 0 && far < 170 && !e.passed) { e.passed = true; on('pass', e.pos); } else if (far > 900) e.passed = false;
    }
    for (const e of this.wrecks) for (let i = 0; i < n; i++) this.fly(e, dt / n, f, on);
    while (this.wrecks[0]?.gone) this.wrecks.shift();
    this.see(dt, f);
    if (this.role !== 'out' || !this.mate.gone) { for (let i = 0; i < n; i++) this.follow(dt / n, f, on); this.mate.decoys.update(dt, this.mate); }
    this.sink(dt, f.breeze);
    this.seek(dt, f);
    this.chase(dt, f, on);
    for (const e of this.alive) for (let i = this.balls.length - 1; i >= 0 && e.life > 0; i--) {
      const b = this.balls[i];
      // Both move within a frame: the round is seen from the jet.
      this.ahead.copy(b.from).addScaledVector(e.vel, dt);
      if (this.near(this.ahead, b.at, e.pos) > HIT) continue;
      this.balls.splice(i, 1); this.harm(e, 0.25, on, 'gun'); on('hit', e.pos);
    }
    this.spend();
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const b = this.shells[i]; this.advance(b, dt);
      this.ahead.copy(b.from).addScaledVector(f.vel, dt);
      if (this.near(this.ahead, b.at, f.pos) < 5) { this.shells.splice(i, 1); this.health = Math.max(0, this.health - 0.04); this.tear(b.at, f); on('struck', f.pos); continue; }
      if (b.age > SHELL || b.at.y < this.ground(b.at.x, b.at.z)) this.shells.splice(i, 1);
    }
    for (let i = 0; i < 4; i++) f.hurt[i] = Math.sqrt(this.torn[i]); // the first hole is felt the most
    if (this.health <= 0) { this.lose('shot'); return; }
    if (this.plane.health <= 0) { this.lose('plane'); return; }
    if ((this.phase as string) === 'lost') return;
    if (this.alive.length) { this.rest = 0; return; }
    // A breath, while the last one falls; after the ace, a while beside the plane that was saved
    if (this.role === 'chased') this.told.saved = true;
    if (this.role !== 'out') { this.role = 'wing'; this.peril = 0; }
    if ((this.rest += dt) < (this.lastAct ? 16 : 6)) return;
    if (this.lastAct) { this.phase = 'done'; return; }
    this.mark++; this.bank[this.mark] = this.points; this.news = 4; this.rest = 0; this.alone = this.role === 'out';
    this.decoys.left = Math.min(DUEL.flares, this.decoys.left + DUEL.more.flares);
    for (const k of ['radar', 'heat'] as const) this.left[k] = Math.min(DUEL[k], this.left[k] + DUEL.more[k]);
    this.health = Math.min(1, this.health + 0.35); for (let i = 0; i < 4; i++) this.torn[i] = this.health >= 1 ? 0 : Math.max(0, this.torn[i] - 0.35);
    this.enter(f);
  }

  /** The player's jet after the last hit: it does not stop in the air, it flies on as a burning wreck. The seat leaves it after a moment. */
  down(f: Flight) {
    const side = this.random() < 0.5 ? -1 : 1, up = UP.clone().applyQuaternion(f.quat);
    this.fate = { ...this.foes[0], pos: f.pos.clone(), vel: f.vel.clone(), quat: f.quat.clone(), up, load: f.load, tilt: f.alpha, spin: 0, life: 0, falling: 0, gone: false, ace: false, firing: false, roll: side * (0.55 + 0.35 * this.random()), shorn: side };
  }

  /** The same away from the air fight, where no other jets are about */
  fell(f: Flight) {
    this.missiles.length = this.shells.length = this.chutes.length = this.foes.length = this.wrecks.length = 0; this.health = this.plane.health = 1; this.why = 'hit';
    this.down(f); this.solo = true;
  }

  /** After the fight is lost, until the page is left: the wreck falls, and the seat comes down under its parachute */
  drift(dt: number, f: Flight, on: (what: Event, at: Vector3) => void) {
    // The airliner goes down in a long glide, towards a field.
    if (this.why === 'plane') { this.centre.y -= 9 * dt; this.cruise(dt); return; }
    const e = this.fate; if (!e || e.gone || dt <= 0) return;
    const was = e.falling, n = Math.max(1, Math.ceil(dt / 0.034));
    for (let i = 0; i < n && !e.gone; i++) this.tumble(e, dt / n, on);
    if (was < 0.7 && e.falling >= 0.7) this.eject(e);
    this.sink(dt, f.breeze); f.pos.copy(e.pos); f.vel.copy(e.vel); f.quat.copy(e.quat); f.load = e.load; f.rpm = Math.max(0.2, f.rpm - dt * 0.5);
  }

  private feat(text: string, more: string, points: number) { this.points += points; this.feats.push({ text, more, points }); }

  /** What is added when the fight is won. A flight taken up midway has no time of its own. */
  bonus(whole: boolean) {
    return { plane: Math.round(this.plane.health * 20) * 10, own: Math.round(this.health * 20) * 10, mate: this.mate.life > 0 ? 100 : 0, time: whole ? Math.round(clamp((330 - this.time) / 180, 0, 1) * 20) * 10 : 0 };
  }

  /** The part of the player's jet that the round came nearest to */
  private tear(at: Vector3, f: Flight) {
    const p = this.ahead.copy(at).sub(f.pos).applyQuaternion(this.turned.copy(f.quat).invert()), i = Math.abs(p.x) > 1.4 ? (p.x < 0 ? 1 : 2) : p.z < 0 ? 0 : 3;
    if (!this.sore.seen[i]) Object.assign(this.sore, { part: i, left: 5 });
    this.sore.seen[i] = true; this.hits++;
    this.torn[i] = Math.min(1, this.torn[i] + 0.14);
  }
  /** Rounds that struck the player since the fight began, and the part that was struck for the first time a moment ago */
  hits = 0;
  private readonly sore = { part: 0, left: 0, seen: [false, false, false, false] };
  private readonly turned = new Quaternion();

  private lose(why: 'shot' | 'hit' | 'plane') { this.phase = 'lost'; this.why = why; }

  /** What the acts are made of: who turns on whom, and how it goes for the partner and the plane */
  private tell(dt: number, f: Flight) {
    const alive = this.alive, first = this.foes[0], p = this.plane;
    if (this.mark === 0 && first.after === 'plane' && (first.pos.distanceTo(f.pos) < 4300 || this.act > 24)) {
      first.after = 'you'; first.wait = 7; this.told.awake = true; if (this.role === 'wing') this.role = 'guard';
    }
    const chaser = alive.find((e) => e.after === 'mate');
    if (this.role === 'wing' && chaser && chaser.pos.distanceTo(this.mate.pos) < 2600) this.role = 'chased';
    if (this.role === 'chased') {
      if (!chaser) { this.role = 'guard'; this.told.saved = true; this.peril = 0; }
      else if (!this.missiles.some((m) => m.foe === chaser && m.lit && !m.after)) this.peril = Math.min(1, this.peril + dt / CHASED);
    } else if (chaser && this.role === 'out') { chaser.after = 'you'; chaser.wait = 6; }
    // He takes the wingman; and the ace too, when the player has had no missile left for a while.
    const other = alive.some((e) => !e.ace); this.dry = this.lastAct && !this.missilesLeft && !this.missiles.some((m) => m.own) ? this.dry + dt : 0;
    if (this.lastAct && this.role === 'wing' && other || this.role === 'guard' && this.dry > 20 && alive.length) this.role = 'hunt';
    if (this.role === 'hunt' && !other && this.dry <= 20) this.role = 'guard';
    p.shotAt = alive.some((e) => e.after === 'plane' && this.mark > 0 && e.pos.distanceTo(p.pos) < 1300 && e.firing);
    if (alive.some((e) => e.after === 'plane' && this.mark > 0 && e.pos.distanceTo(p.pos) < 1300)) p.health = Math.max(0, p.health - dt / TOUGH);
  }

  /** The partner */
  private follow(dt: number, f: Flight, on: (what: Event, at: Vector3) => void) {
    const m = this.mate, want = this.want, slot = this.lead_;
    if (m.gone) return;
    if (m.life <= 0) { this.tumble(m, dt, on); return; }
    m.weave += dt;
    if (this.role === 'chased') {
      if (this.peril >= 1) { m.life = 0; m.roll = 1; this.role = 'out'; on('kill', m.pos); this.eject(m); return; }
      // From one side to the other, as hard as he can
      const v = m.vel.length(), side = Math.sin(m.weave * 0.42) > 0 ? 1 : -1;
      want.copy(m.vel).divideScalar(v); slot.set(-want.z * side, 0.12 * Math.sin(m.weave * 0.3), want.x * side); want.multiplyScalar(0.25).add(slot);
      if (Math.sin(m.weave * 0.42) ** 2 < 0.02 && this.random() < dt * 6) m.decoys.throw(m);
      this.carry(m, dt, want, 5.2, 250, on); return;
    }
    const prey = this.role === 'hunt' ? this.alive.find((e) => !e.ace) ?? this.alive[0] : undefined;
    if (prey) {
      want.copy(prey.pos).addScaledVector(prey.vel, 0.8).sub(m.pos); const far = want.length(); want.normalize();
      if (this.act > 26 && far < 4200 && want.dot(m.vel) > 0.9 * m.vel.length() && !this.missiles.some((x) => x.foe === prey)) {
        if (!prey.ace) this.told.mine = true; on('launch', m.pos);
        this.missiles.push({ pull: new Vector3(), at: m.pos.clone().addScaledVector(m.up, -1.5), way: m.vel.clone().normalize(), speed: m.vel.length(), age: 0, after: null, foe: prey, tried: true, easy: false, kind: 'heat', own: false, lit: true, side: 1, fall: new Vector3(), sure: true });
      }
      this.carry(m, dt, want, 6, 285, on); return;
    }
    const lead = this.role === 'guard' ? this.plane : f;
    if (this.role === 'guard') slot.set(75, 8, 40).applyQuaternion(this.plane.quat).add(this.plane.pos); else this.slot(f, slot);
    const gap = slot.distanceTo(m.pos);
    if (gap > 420) { want.copy(slot).addScaledVector(lead.vel, Math.min(3, gap / 400)).sub(m.pos); this.carry(m, dt, want, 6, Math.min(330, lead.vel.length() + 90), on); return; }
    // Near by he does what a wingman does: he sees his leader's turn, turns with him, and flies back to his place, all of it with his own wings.
    slot.y = Math.max(slot.y, this.ground(m.pos.x, m.pos.z) + 40);
    const v = m.vel.length(), way = this.step.copy(m.vel).divideScalar(Math.max(v, 1)), push = want.copy(slot).sub(m.pos).multiplyScalar(0.35).addScaledVector(this.gap.copy(lead.vel).sub(m.vel), 0.9).add(this.led);
    const along = push.dot(way); this.lift.copy(push).addScaledVector(way, -along).clampLength(0, 7.5 * G);
    this.bend(m, dt, this.lift, 7.5, clamp(along, -14, 11), on);
  }
  private readonly gap = new Vector3();
  /** How the partner's leader changes his path, m/s2, as a pilot beside him sees it: a moment late */
  private readonly led = new Vector3(); private readonly before = new Vector3(); private leader: object | null = null;
  private see(dt: number, f: Flight) {
    const lead = this.role === 'guard' ? this.plane : f;
    if (this.leader !== lead) { this.leader = lead; this.led.set(0, 0, 0); } else if (dt > 0) this.led.lerp(this.before.negate().add(lead.vel).divideScalar(dt).clampLength(0, 90), Math.min(1, dt / 0.25));
    this.before.copy(lead.vel);
  }

  private sink(dt: number, air: Vector3) {
    for (const c of this.chutes) {
      c.age += dt;
      // The seat is thrown up and falls in a curve, slowed by the air; once the canopy has filled, he sinks at about 6.5 m/s and the wind takes him along.
      const open = clamp((c.age - CHUTE) / 1.1, 0, 1), down = c.at.y > this.ground(c.at.x, c.at.z) + 2.6;
      if (!down) { c.move.set(0, 0, 0); continue; }
      const hold = 1 - Math.exp(-dt * (0.45 + 2.2 * open));
      c.move.x += (air.x - c.move.x) * hold; c.move.z += (air.z - c.move.z) * hold; c.move.y += -9.81 * dt * (1 - open) + (-6.5 - c.move.y) * hold * open; c.at.addScaledVector(c.move, dt);
    }
  }

  private eject(e: Foe) { this.chutes.push({ at: e.pos.clone(), move: e.vel.clone().multiplyScalar(0.55).addScaledVector(UP, 25), age: 0 }); }

  private harm(e: Foe, much: number, on: (what: Event, at: Vector3) => void, by: By) {
    if (e.life <= 0) return;
    // The ace gets away from the first missile with a smoking jet, and turns on the player.
    if (e.ace && much >= 1 && e.life > 0.6) { much = 0.6; this.told.luck = true; e.after = 'you'; e.wait = 5; on('hit', e.pos); if (by === 'missile') this.feat("QUZG'UN IS HIT [QUZG'UN YARALANDI]", 'One more will do it [Yana bir zarba kerak]', WORTH.luck); }
    e.life -= much;
    if (e.life > 0.001) return;
    e.life = 0; e.firing = false; this.downed++; if (by !== 'mate') this.mine++; if (by === 'gun') this.gunned++; e.roll = (this.random() < 0.5 ? -1 : 1) * (0.2 + 0.8 * this.random());
    // It rolls fast because one wing is gone, and towards that side: the other one still lifts. How often is by judgement, about two in three.
    e.shorn = by !== 'ground' && Math.abs(e.roll) > 0.45 ? Math.sign(e.roll) : 0; on('kill', e.pos); this.eject(e);
    if (this.target === e) { this.target = null; this.lock = 0; }
    const own = by !== 'mate', saves = own && e.after === 'mate' && this.role === 'chased';
    this.feat(!own ? 'BURGUT GOT ONE [BURGUT URIB TUSHIRDI]' : by === 'ground' ? 'BANDIT HIT THE GROUND [RAQIB YERGA URILDI]' : e.ace ? "QUZG'UN IS DOWN [QUZG'UN URIB TUSHIRILDI]" : 'SPLASH ONE [URIB TUSHIRILDI]',
      saves ? 'You saved Burgut [Burgutni qutqardingiz]' : by === 'gun' ? "Guns kill [To'p bilan]" : '', own ? (e.ace ? WORTH.ace : WORTH.jet) + (by === 'gun' ? WORTH.gun : 0) + (saves ? WORTH.saved : 0) : 0);
  }

  /** The nearest jet in sight of the seeker, and how firmly it is held */
  private seek(dt: number, f: Flight) {
    const nose = this.ahead.set(0, 0, -1).applyQuaternion(f.quat);
    let best: Foe | null = null, least = Infinity;
    for (const e of this.alive) {
      this.to.copy(e.pos).sub(f.pos);
      const far = this.to.length(), off = Math.acos(clamp(this.to.dot(nose) / Math.max(far, 1), -1, 1));
      // One that a missile is already on its way to can wait; the one in the frame stays there as long as it makes sense.
      const rank = off * 2500 + far + (this.missiles.some((m) => m.foe === e && !m.after) ? 4000 : 0) - (e === this.target ? 900 : 0);
      if (rank < least) { best = e; least = rank; }
    }
    if (best !== this.target) { this.target = best; this.lock = 0; }
    if (!best) { this.lock = 0; return; }
    this.to.copy(best.pos).sub(f.pos);
    const far = this.to.length(), { left } = this;
    // Radar far out, heat near by, and what is left when one kind is gone. A new seeker has to find the jet anew.
    const kind: Arm = !left.heat ? 'radar' : !left.radar ? 'heat' : this.chosen === 'radar' ? (far < 1900 ? 'heat' : 'radar') : far > 2500 ? 'radar' : 'heat';
    if (kind !== this.chosen) { this.chosen = kind; this.lock = Math.min(this.lock, 0.4); }
    const eye = EYES[kind], seen = left[kind] > 0 && far < eye.far && this.to.dot(nose) > far * Math.cos(eye.cone);
    this.lock = clamp(this.lock + (seen ? dt / eye.hold : -dt * 2.5), 0, 1);
  }

  private readonly lead_ = new Vector3(); private readonly want = new Vector3(); private readonly dir = new Vector3(); private readonly lift = new Vector3(); private readonly aside = new Vector3(); private readonly basis = new Matrix4();

  /** One of the others: what it wants, then as much of it as a jet can do */
  private fly(e: Foe, dt: number, f: Flight, on: (what: Event, at: Vector3) => void) {
    if (e.gone) return;
    if (e.life <= 0) { this.tumble(e, dt, on); return; }
    const v = e.vel.length(), dir = this.dir.copy(e.vel).divideScalar(Math.max(v, 1)), want = this.want;
    const mine = e.after === 'you', prey: Body = mine ? f : e.after === 'mate' ? this.mate : this.plane;
    const to = this.aside.copy(f.pos).sub(e.pos), far = to.length(); to.divideScalar(Math.max(far, 1));
    const facing = to.dot(dir), nose = this.step.set(0, 0, -1).applyQuaternion(f.quat), aimedAt = -to.dot(nose);
    const missile = this.missiles.find((m) => m.foe === e && m.lit && !m.after && m.at.distanceTo(e.pos) < 3200);
    e.weave += dt; e.wait -= dt;
    let pull = e.turn, fast = 262;
    if (missile) {
      // Across the missile's path and down, as hard as it can
      want.copy(dir).addScaledVector(missile.way, -dir.dot(missile.way)); if (want.lengthSq() < 0.02) want.crossVectors(missile.way, UP);
      want.normalize(); want.y -= 0.35; pull = Math.min(8, e.turn + 2.4); fast = 290;
      if (!missile.tried && missile.at.distanceTo(e.pos) < 1500) { missile.tried = true; if (this.random() < e.wary) e.decoys.throw(e); }
    } else if (far < 420 && facing > 0.6) { want.crossVectors(to, UP).normalize().multiplyScalar(this.basis.elements[0] >= 0 ? 1 : -1).addScaledVector(dir, 0.6); pull = 7; }
    else if (far < 2600 && aimedAt > 0.88 && facing < 0.3) {
      // Somebody sits behind it: it breaks to the side they are on, the nose now higher, now lower, and after each rest it may break the
      // other way. From straight behind there is no side, so it keeps the one it has.
      const right = this.lead_.crossVectors(dir, UP).normalize(), over = to.dot(right), rest = Math.sin(e.weave * 0.5) > 0.1;
      if (Math.abs(over) > 0.25) e.side = Math.sign(over); else if (!e.side || (e.rested && !rest && this.random() < 0.6)) e.side = e.side ? -e.side : this.random() < 0.5 ? -1 : 1;
      e.rested = rest;
      want.copy(right).multiplyScalar(e.side).addScaledVector(to, 0.25); want.y += Math.sin(e.weave * 0.9) * 0.45 + clamp((v - 200) / 150, -0.3, 0.3); pull = e.turn * 0.65; fast = 215;
      // Nobody pulls that hard for ever: now and then it lets go for a few seconds, and that is the moment for the gun.
      if (rest) { want.copy(dir).addScaledVector(right, e.side * 0.05); pull = 1.4; }
    } else if (!mine && this.mark === 0) {
      // Beside the plane, much too near
      this.beside(want).addScaledVector(prey.vel, 1.2).sub(e.pos); fast = clamp(160 + (want.length() - 192) * 0.25, 140, 280); pull = 4;
    } else if (!mine) {
      // On the tail of the partner or of the plane, a few hundred metres back
      want.copy(prey.pos).addScaledVector(prey.vel, e.after === 'mate' ? -1.6 : -2.2).sub(e.pos); const gap = want.length();
      if (gap < 350) want.copy(prey.pos).sub(e.pos);
      fast = clamp(prey.vel.length() + (gap - 200) * 0.12, 150, 300); pull = e.turn + 1.5;
    } else {
      // After the player, ahead of them by the way they cover meanwhile
      want.copy(f.pos).addScaledVector(f.vel, clamp(far / 1000, 0, 1.6)).sub(e.pos).normalize();
      fast = far > 3000 ? 300 : 255;
      // A pilot in a long turn lives on speed: fast, it pulls harder and lets the turn climb; slow, it eases off and lets the nose drop to win
      // some back. So its circle is never flat and even.
      const off = clamp((0.75 - want.dot(dir)) / 0.5, 0, 1), rich = clamp((v - 205) / 45, -1, 1);
      pull *= 1 + off * (0.10 * rich - 0.15 + 0.10 * Math.sin(e.weave * 0.8)); want.y += off * 0.15 * rich;
    }
    if (!this.carry(e, dt, want, pull, fast, on)) return;
    // Its own weapons: a missile only after it has held its nose on the player for a while, and only one at a time in the air
    dir.copy(e.vel).normalize(); to.copy(prey.pos).sub(e.pos); const range = to.length(), at = to.dot(dir) / Math.max(range, 1);
    e.aimed = mine && at > 0.95 && range > 1100 && range < 4500 ? e.aimed + dt : 0;
    if (e.aimed > e.patience && e.wait <= 0 && !this.missiles.some((m) => !m.foe)) {
      e.wait = 15; e.aimed = 0;
      this.missiles.push({ pull: new Vector3(), at: e.pos.clone().addScaledVector(e.up, -1.2), way: dir.clone(), speed: e.vel.length(), age: 0, after: null, foe: null, tried: false, easy: null, kind: 'heat', own: false, lit: true, side: 1, fall: new Vector3(), sure: true });
      on('launch', e.pos);
    }
    e.burst = e.burst > 0 ? e.burst - dt : e.burst < 0 ? Math.min(0, e.burst + dt) : at > (mine ? 0.996 : 0.97) && range < (mine ? 850 : 1300) && (mine ? aimedAt < 0.3 : this.mark > 0) && !missile ? 0.9 : 0;
    if (e.firing && e.burst <= 0) e.burst = -2.6;
    e.firing = e.burst > 0;
    if (e.firing && this.random() < dt * 36) {
      // It leads its target, but not well.
      const t = range / 1000, way = new Vector3().copy(prey.pos).addScaledVector(prey.vel, t).sub(e.pos).addScaledVector(e.vel, -t).normalize(), stray = () => (this.random() + this.random() - 1) * 0.022;
      if (way.dot(dir) < 0.97) way.copy(dir);
      const move = way.add(new Vector3(stray(), stray(), stray())).normalize().multiplyScalar(1040).add(e.vel), from = e.pos.clone().addScaledVector(dir, 5);
      this.shells.push({ at: from, from: from.clone(), move, age: 0, tracer: true });
    }
  }

  /** As much of what a jet wants as it can do. False once it has struck the ground. */
  private carry(e: Foe, dt: number, want: Vector3, pull: number, fast: number, on: (what: Event, at: Vector3) => void) {
    const v = e.vel.length(), dir = this.dir.copy(e.vel).divideScalar(Math.max(v, 1));
    want.normalize();
    // The ground comes first: seconds ahead of it, not metres
    let low = Infinity;
    for (const t of [0, 2, 4, 6.5]) low = Math.min(low, e.pos.y + Math.min(0, dir.y) * v * t * 0.8 - this.ground(e.pos.x + dir.x * v * t, e.pos.z + dir.z * v * t));
    if (low < 650) { const k = clamp((650 - low) / 350, 0, 1); want.setY(want.y * (1 - k) + k * 0.9).addScaledVector(dir, k * 0.4).normalize(); pull = Math.max(pull, 3 + 4.5 * k); }
    if (e.pos.y > 7500) want.y = Math.min(want.y, -0.1);

    // Bank first, then pull
    const lift = this.lift.copy(want).addScaledVector(dir, -want.dot(dir)), off = Math.acos(clamp(want.dot(dir), -1, 1));
    if (lift.lengthSq() < 1e-6) lift.copy(e.up); lift.normalize().multiplyScalar(Math.min(off * v * 1.5, pull * G));
    // No more than its engine gives: about what the game's own jets gain low down, less in thin air. So it cannot climb steeply and gain speed as well.
    const most = 8.5 * Math.exp(-Math.max(0, e.pos.y) / 9500);
    return this.bend(e, dt, lift, pull, clamp((fast - v) * 0.16, -6, most), on);
  }

  /**
   * How a jet of this size gets its path round: it rolls until its roof points where the pull is needed, and pulls the more the nearer it
   * is to that. Neither starts or stops at once. `lift`: the push it wants across its path, m/s2, without its weight; `thrust`: along it.
   */
  private bend(e: Foe, dt: number, lift: Vector3, pull: number, thrust: number, on: (what: Event, at: Vector3) => void) {
    const v = e.vel.length(), dir = this.dir.copy(e.vel).divideScalar(Math.max(v, 1));
    lift.addScaledVector(UP, G).addScaledVector(dir, -G * dir.y);
    const need = lift.length() / G; lift.normalize();
    e.up.addScaledVector(dir, -e.up.dot(dir)).normalize();
    const turn = Math.atan2(this.aside.crossVectors(e.up, lift).dot(dir), e.up.dot(lift)), quick = (3.8 - 0.2 * e.load) * clamp(need / 0.6, 0, 1); // almost weightless there is nothing to roll towards
    e.spin += (clamp(turn * 3, -quick, quick) - e.spin) * Math.min(1, dt / 0.18);
    e.up.applyAxisAngle(dir, e.spin * dt);
    const most = Math.min(pull + 1, 9, (v / 140) ** 2 * 3.6);
    e.load += (clamp(need * Math.max(0, Math.cos(turn)), 0, most) - e.load) * Math.min(1, dt / 0.3);
    e.vel.addScaledVector(e.up, e.load * G * dt).addScaledVector(UP, -G * dt);
    // Turns cost speed, and the slower the jet the sooner; the engine brings it back slowly.
    // What a pull costs beyond level flight grows with its square and shrinks with the pressure of the air: the game's own F-16, 12 tonnes.
    const now = e.vel.length(), press = 0.6125 * Math.exp(-Math.max(0, e.pos.y) / 9500) * v * v * F16.wingArea / 12_000;
    const power = 8.5 * Math.exp(-Math.max(0, e.pos.y) / 9500), cost = F16.liftDrag * G * G * (e.load ** 2 - 1) / press;
    const next = clamp(now + Math.min(thrust, power - cost) * dt, 120, 330);
    e.vel.multiplyScalar(next / now); e.pos.addScaledVector(e.vel, dt); dir.copy(e.vel).normalize();
    this.pose(e, dir, dt);
    const floor = this.ground(e.pos.x, e.pos.z) + 3;
    // The partner may fly into the ground too: that is a loss, not one more enemy brought down.
    if (e.pos.y < floor) { if (this.foes.includes(e)) this.harm(e, 1, on, 'ground'); else if (e.life > 0) { e.life = 0; this.role = 'out'; } e.gone = true; on('wreck', e.pos); return false; }
    return true;
  }

  /**
   * Out of hand: no engine, torn skin, and a wing that still lifts a little. So it does not fall like a stone: it goes round and round on its way
   * down, in a wide corkscrew when it rolls slowly, about its own axis when it rolls fast. How fast and how wide is by judgement.
   */
  private tumble(e: Foe, dt: number, on: (what: Event, at: Vector3) => void) {
    const dir = this.dir.copy(e.vel).normalize();
    e.falling += dt; const v = e.vel.length(), wild = Math.abs(e.roll);
    e.load += ((2.6 - 1.8 * wild) * Math.min(1.3, (v / 230) ** 2) - e.load) * Math.min(1, dt / 0.5);
    e.up.addScaledVector(dir, -e.up.dot(dir)).normalize();
    e.vel.addScaledVector(e.up, e.load * G * dt); e.vel.y -= G * dt; e.vel.multiplyScalar(1 - Math.min(0.5, 6 * (v / 250) ** 2 / Math.max(v, 1) * dt)); e.pos.addScaledVector(e.vel, dt);
    e.up.applyAxisAngle(dir, e.roll * dt * Math.min(3.4, e.falling * 1.6)); this.pose(e, dir, dt);
    if (e.pos.y < this.ground(e.pos.x, e.pos.z) + 2) { e.gone = true; on('wreck', e.pos); }
  }

  /** Wings where the pull is, and the nose above the path by the angle that this load needs at this speed: that of the game's own F-16, up to its 25 degrees */
  private pose(e: Foe, dir: Vector3, dt: number) {
    e.tilt += (clamp(0.041 * e.load * (210 / Math.max(e.vel.length(), 60)) ** 2 * Math.exp((e.pos.y - 3000) / 9500), -0.1, 0.44) - e.tilt) * Math.min(1, dt / 0.15);
    const right = this.aside.crossVectors(dir, e.up).normalize(), up = this.lift.crossVectors(right, dir);
    this.basis.makeBasis(right, up, this.want.copy(dir).negate());
    e.quat.setFromRotationMatrix(this.basis).multiply(TILT.setFromAxisAngle(RIGHT, e.tilt));
  }

  /** Every missile bends towards its jet, or towards a fresh flare */
  private chase(dt: number, f: Flight, on: (what: Event, at: Vector3) => void) {
    f.cargo = this.left.radar * WEIGHS.radar + this.left.heat * WEIGHS.heat; f.rails = this.left.heat; f.doors = this.bays[0] + this.bays[1];
    for (const [i, side] of [-1, 1].entries()) { const open = this.missiles.some((m) => m.own && m.kind === 'radar' && m.side === side && m.age < 0.5); this.bays[i] = clamp(this.bays[i] + (open ? dt : -dt) / DOORS, 0, 1); }
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i], kind = m.foe ? OURS : THEIRS, prey = m.foe ?? f, decoys = m.foe ? m.foe.decoys : this.decoys;
      m.age += dt;
      if (!m.lit) {
        if (m.age < 0) { this.hang(m, f); if (m.age - dt <= -DOORS + 1e-6) on('doors', m.at); continue; }
        if (m.kind === 'radar') {
          if (m.age - dt < 0) { this.hang(m, f); m.fall.addScaledVector(this.lift.set(0, -1, 0).applyQuaternion(f.quat), 8); on('drop', m.at); m.at.addScaledVector(m.fall, m.age).addScaledVector(f.vel, -m.age); continue; }
          m.fall.y -= G * dt; m.at.addScaledVector(m.fall, dt);
          if (m.age < FALL) continue;
        } else this.hang(m, f);
        m.lit = true; m.speed = m.fall.length(); on('lit', m.at); continue;
      }
      if (!m.after && m.at.distanceTo(prey.pos) < LURE) {
        const hot = decoys.list.find((a) => a.age < HOT && a.age > 0.1 && a.at.distanceTo(m.at) < LURE);
        if (hot && (m.easy ??= !m.foe || this.random() < FOOLED[m.sure ? 0 : 1])) m.after = hot;
      }
      const goal = m.after ? m.after.at : prey.pos, move = m.after ? m.after.way : prey.vel, n = Math.ceil(dt / 0.02), h = dt / n;
      let gone = m.age > kind.life || (!!m.foe && m.foe.life <= 0);
      for (let k = 0; k < n && !gone; k++) {
        const to = this.to.copy(goal).addScaledVector(move, (k + 1) * h - dt).sub(m.at), d = to.length();
        to.addScaledVector(move, meet(to, move, m.speed)).normalize();
        // It leaves the jet straight, then turns.
        m.speed = guide(m.way, m.pull, m.speed, m.age, kind, to, h, m.age > (m.own ? 0.8 : 0.25));
        // Too slow to follow anybody, or already past: it does not come round for a second try.
        if (m.age > kind.burn && m.speed < SPENT || m.age > 1 && m.way.dot(to) < 0) gone = true;
        m.at.addScaledVector(m.way, m.speed * h);
        if (d < kind.fuse + m.speed * h * 0.5) {
          gone = true;
          if (m.after) break;
          if (m.foe) this.harm(m.foe, 1, on, m.own ? 'missile' : 'mate'); else { on('air', m.at); this.missiles.splice(i, 1); this.lose('hit'); return; }
        } else if (m.age > 0.6 && m.at.y < this.ground(m.at.x, m.at.z)) gone = true;
      }
      if (gone) { on('air', m.at); this.missiles.splice(i, 1); }
    }
  }

  hint(f: Flight, desk: boolean) {
    const threat = this.threat(f), e = this.target;
    if (threat) return threat.far > LURE ? 'Missile launch! Let it come closer, get ready [Raketa uchdi! Yaqinlashsin, tayyor turing]' : this.decoys.left ? (desk ? 'Now! Press T: flares [Hozir! T ni bosing: tuzoq]' : 'Now! Tap Flares [Hozir! Tuzoqni bosing]') : 'Missile close! Break hard [Raketa yaqin! Keskin buriling]';
    const slow = this.wide >= 3;
    if (this.sore.left) return SORE[this.sore.part];
    if (this.behind(f)) return this.hung >= 3 ? 'Behind you! Too slow: nose down for speed [Orqangizda! Juda sekin: tezlik uchun burunni pastga tushiring]' : slow ? 'Behind you! Reduce power and pull [Orqangizda! Tortqini kamaytirib, keskin buriling]' : 'Behind you! Break hard [Orqangizda! Keskin buriling]';
    if (this.news) return 'Checkpoint: if you go down, you continue from here [Nuqta saqlandi: xato qilsangiz, shu yerdan davom etasiz]';
    if (!e) return this.lastAct && !this.alive.length ? "Victory! Humo is on its way to a safe landing [G'alaba! Humo xavfsiz qo'nishga ketyapti]" : 'Splash! Stay sharp, there may be more [Urildi! Hushyor turing, yana kelishi mumkin]';
    const z = this.zone(f, e), far = z.far, [who, whom] = this.role === 'chased' && e.after === 'mate' ? ["the one on Burgut's tail", 'Burgutning orqasidagini'] : e.after === 'plane' ? (e.ace ? ["Quzg'un", "Quzg'unni"] : ['the bogey', 'Begona samolyotni']) : ['the bandit', 'Raqibni'];
    if (this.waiting) return "Get closer: who is that next to the airliner? [Yaqinlashing: yo'lovchi samolyoti yonidagi kim?]";
    if (this.missiles.some((m) => m.own && m.foe === e && !m.after)) return 'Missile away! Wait for the hit [Uchdi! Tegishini kuting]';
    // The one who shoots at the airliner leaves it as soon as a missile is after him: here early is better than sure.
    if (this.ready(f) && e.after === 'plane' && this.mark > 0) return desk ? `Now! Press R: make ${who} leave Humo [Hozir! R ni bosing: ${whom} Humodan chalg'iting]` : `Now! Tap Missile: make ${who} leave Humo [Hozir! Raketani bosing: ${whom} Humodan chalg'iting]`;
    if (this.ready(f)) return z.far < z.sure ? (desk ? 'Now! Press R: missile [Hozir! R ni bosing: raketa]' : 'Now! Tap Missile [Hozir! Raketani bosing]') : 'In range, but closer is surer [Yetadi, lekin yaqinroqdan aniqroq tegadi]';
    if (this.onTarget(f)) return desk ? 'Hold Space: fire [Probelni bosib turing: oting]' : 'Hold Fire [Otishni bosib turing]';
    // Every fight is flown with the burner; without it a hard turn eats the speed and it does not come back.
    if (f.controls.throttle <= AB_GATE && f.fuel > 800 && (this.hung >= 3 || (f.indicated < 160 && f.controls.pitch > 0.45))) return desk ? (this.hung >= 3 ? "Too slow to turn: hold Shift for the burner, let go of S [Burilish uchun juda sekin: Shift ni bosib turing, S ni qo'yib yuboring]" : 'Losing speed: hold Shift for the burner [Tezlik tushyapti: Shift ni bosib turing, tortqi oxirigacha chiqsin]')
      : this.hung >= 3 ? "Too slow to turn: throttle all the way up, ease the stick [Burilish uchun juda sekin: tortqini oxirigacha suring, dastakni bo'shating]" : 'Losing speed: throttle all the way up [Tezlik tushyapti: tortqini oxirigacha suring]';
    if (this.hung >= 3) return 'Too slow to turn: ease the stick, let the speed build [Burilish uchun juda sekin: dastakni bo\'shating, tezlik yig\'ilsin]';
    if (far < REACH && (!this.missilesLeft || far < z.least)) return 'Put the circle on the jet [Doirachani samolyot ustiga keltiring]';
    // A chase over kilometres is won by the burner alone: after a turn with less power somebody has to say so.
    if (far > Math.max(z.most, 3500) && f.controls.throttle < 0.85 && !slow && this.to.copy(e.pos).sub(f.pos).angleTo(f.vel) < 0.45) return desk ? `Far away: hold Shift, full throttle, catch ${who} [Uzoqda: Shift ni bosib turing, ${whom} quvib yeting]` : `Far away: throttle all the way up, catch ${who} [Uzoqda: tortqini oxirigacha suring, ${whom} quvib yeting]`;
    if (this.lock >= 1) return far > z.most ? 'Locked. Get closer [Ushlandi. Yaqinroq boring]' : 'Locked [Ushlandi]';
    if (this.lock > 0) return 'Keep your nose on him: the missile is locking on [Burunni unga qaratib turing: raketa nishonni ushlayapti]';
    if (slow) return 'Too fast to turn: reduce power and pull harder [Burilish uchun juda tez: tortqini kamaytirib, dastakni qattiqroq torting]';
    return `Follow the arrow: stop ${who} [Strelka tomonga uching: ${whom} to'xtating]`;
  }
}
/** Where the missiles hang on the F-35A, metres from its middle, on the right */
export const BAY = [0.78, -0.62, -1.9];
export const RAIL = [4.35, -0.42, 0.3];
/** Said once for each part of the player's jet that is struck */
const SORE = ['Nose hit: a little more drag [Burunga tegdi: havo qarshiligi biroz oshdi]', 'Left wing hit: it drops in hard turns [Chap qanotga tegdi: keskin burilishda pastga tortadi]', "Right wing hit: it drops in hard turns [O'ng qanotga tegdi: keskin burilishda pastga tortadi]", 'Tail hit: less power [Dumga tegdi: kuch kamaydi]'];
const TILT = new Quaternion(), RIGHT = new Vector3(1, 0, 0);
