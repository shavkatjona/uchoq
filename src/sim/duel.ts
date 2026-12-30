import { Matrix4, Quaternion, Vector3 } from 'three';
import type { Plane } from '../planes';
import { Flares, type Flare } from './flares';
import { clamp, type Flight } from './flight';
import { Gun, type Ball } from './gun';

/** Missiles and presses of flares at the start, and what is added before each new fight */
export const DUEL = { missiles: 6, flares: 8, more: [2, 4] as const };
/** The other side in each fight: how hard they turn (g), how often they see a missile in time, and how steadily they hold on */
const FIGHTS: { turn: number; wary: number; patience: number }[][] = [
  [{ turn: 4, wary: 0.5, patience: 3.2 }],
  [{ turn: 5, wary: 0.75, patience: 2.5 }],
  [{ turn: 5, wary: 0.75, patience: 2.6 }, { turn: 5.6, wary: 0.9, patience: 2.1 }],
];
export const FOES = FIGHTS.reduce((n, l) => n + l.length, 0);
/** The seeker sees this far, metres, and this far from the nose, radians; so many seconds until it holds on */
export const SIGHT = 5000; const CONE = 0.62, HOLD = 1.5;
/** Gun: worth firing within so many metres, and how near a round has to pass */
export const REACH = 1300; const HIT = 8, G = 9.81;
/** Missiles: speed, how fast they turn (radians a second), seconds they fly, how near they have to come. The player's are the better ones. */
const OURS = { fast: 820, turn: 0.95, life: 14, fuse: 15, burn: 4 }, THEIRS = { fast: 520, turn: 0.6, life: 11, fuse: 13, burn: 11 };
/** The player's missile is hard to fool: a flare draws it only so often */
const FOOLED = 0.6;
/** A flare draws a missile while it is this young and this near */
const HOT = 4, LURE = 2000;
/** Seconds one of their rounds is followed */
const SHELL = 1.9;

export type Shot = { at: Vector3; way: Vector3; speed: number; age: number; after: Flare | null; /** The jet it was fired at; none: the player */ foe: Foe | null; tried: boolean; /** Whether it follows flares, decided when it sees the first */ easy: boolean | null };
export interface Foe {
  pos: Vector3; vel: Vector3; quat: Quaternion; up: Vector3; load: number;
  /** 1 whole, 0 lost; then it falls */
  life: number; falling: number; gone: boolean;
  turn: number; wary: number; patience: number;
  decoys: Flares; firing: boolean; burst: number; aimed: number; wait: number; weave: number; roll: number;
}
/** What happened, for sound and pictures */
export type Event = 'hit' | 'kill' | 'air' | 'launch' | 'wreck' | 'struck';

const UP = new Vector3(0, 1, 0);

/**
 * A fight in the air, three times over: one jet, a better one, then two at once. They fly by the same rules as a real jet does:
 * they bank first and then pull, lose speed in hard turns, turn into an attacker, break away from a missile and throw flares.
 */
export class Duel extends Gun {
  phase: 'fight' | 'done' | 'lost' = 'fight';
  why: 'shot' | 'hit' = 'hit';
  readonly foes: Foe[] = [];
  readonly missiles: Shot[] = [];
  /** The boxes are under the tail. */
  readonly decoys = new Flares([0.8, -0.85, 3.4]);
  /** Rounds that the others have fired */
  readonly shells: Ball[] = [];
  /** Which fight, from 0. Also the place from which it can be taken up again. */
  mark = 0;
  downed = 0; missilesLeft = 0; time = 0;
  /** The player's own jet: 1 whole, 0 lost */
  health = 1;
  /** The jet in the frame, and how far the seeker has got with it, 0 to 1 */
  target: Foe | null = null; lock = 0;
  thrown = 0;
  private rest = 0; private news = 0;

  constructor(ground: (x: number, z: number) => number, random: () => number = Math.random) { super(ground, random); }

  get flares() { return [this.decoys.list, ...this.foes.map((e) => e.decoys.list)]; }
  get alive() { return this.foes.filter((e) => e.life > 0); }

  start(f: Flight, gun: Plane['gun'], from = 0) {
    f.startInAir(2600, 245, 0.9);
    this.arm(gun);
    this.phase = 'fight'; this.mark = from; this.downed = FIGHTS.slice(0, from).reduce((n, l) => n + l.length, 0);
    this.time = this.lock = this.rest = this.news = this.thrown = 0; this.health = 1; this.target = null;
    this.missilesLeft = DUEL.missiles; this.decoys.reset(DUEL.flares);
    this.missiles.length = this.shells.length = 0;
    this.enter(f);
  }

  /** They come from ahead, seven kilometres away, a little to one side. */
  private enter(f: Flight) {
    this.foes.length = 0;
    const c = new Vector3().copy(f.vel).setY(0); if (c.lengthSq() < 1) c.set(0, 0, -1); c.normalize();
    FIGHTS[this.mark].forEach((kind, i) => {
      const side = (i ? -1 : 1) * (900 + this.random() * 500), far = 6800 + i * 600;
      const pos = new Vector3(f.pos.x + c.x * far - c.z * side, 0, f.pos.z + c.z * far + c.x * side);
      pos.y = Math.max(this.ground(pos.x, pos.z) + 900, clamp(f.pos.y, 1500, 6000) + 250 + i * 300);
      const vel = c.clone().multiplyScalar(-245);
      this.foes.push({
        ...kind, pos, vel, quat: new Quaternion(), up: UP.clone(), load: 1, life: 1, falling: 0, gone: false,
        decoys: new Flares([0.6, -0.7, 5], this.random), firing: false, burst: 0, aimed: 0, wait: 9 + i * 5, weave: this.random() * 6, roll: 0,
      });
      this.foes[i].decoys.reset(4);
    });
  }

  /**
   * Where the ring stands beside the jet: a round fired now meets the jet when the ring lies on it. That is the place the round
   * reaches after the time it needs to get to where the jet will be, less the way the jet covers meanwhile.
   */
  lead(f: Flight, e: Foe, out: Vector3) {
    let t = 0, far = 0;
    for (let i = 0; i < 4; i++) { far = this.to.copy(e.pos).addScaledVector(e.vel, t).distanceTo(f.pos); t = this.takes(f, far); }
    return this.aim(f, far, out).addScaledVector(e.vel, -t);
  }

  onTarget(f: Flight) {
    const e = this.target;
    return !!e && this.rounds > 0 && e.pos.distanceTo(f.pos) < REACH && this.lead(f, e, this.step).distanceTo(e.pos) < 10;
  }

  /** Lets a missile go at the jet that the seeker holds */
  launch(f: Flight) {
    if (this.phase !== 'fight' || !this.missilesLeft || !this.target || this.lock < 1) return false;
    this.missilesLeft--;
    this.missiles.push({ at: new Vector3(0.6, -1.6, -1).applyQuaternion(f.quat).add(f.pos), way: new Vector3(0, -0.04, -1).applyQuaternion(f.quat).normalize(), speed: f.speed, age: 0, after: null, foe: this.target, tried: false, easy: null });
    return true;
  }

  flare(f: Flight) { return this.phase === 'fight' && this.decoys.throw(f); }

  /** The missile that is nearest to the player and still after them */
  threat(f: Flight) {
    let near: Shot | null = null, far = Infinity;
    for (const m of this.missiles) { const d = m.at.distanceTo(f.pos); if (!m.foe && !m.after && d < far) { near = m; far = d; } }
    return near && { missile: near, far };
  }

  /** The jet that sits behind the player and points at them */
  behind(f: Flight) {
    return this.alive.find((e) => {
      const to = this.to.copy(f.pos).sub(e.pos), far = to.length();
      return far < 2600 && to.dot(e.vel) > far * e.vel.length() * 0.94 && to.dot(f.vel) > far * f.speed * 0.3;
    }) ?? null;
  }

  update(dt: number, f: Flight, fire: boolean, onShot: () => void, on: (what: Event, at: Vector3) => void) {
    if (this.phase !== 'fight') return;
    this.time += dt; this.news = Math.max(0, this.news - dt);
    this.shoot(dt, f, fire, onShot);
    this.thrown = this.decoys.update(dt, f);
    // Small steps, so that turns are the same at any frame rate
    const n = Math.max(1, Math.ceil(dt / 0.034));
    for (const e of this.foes) { for (let i = 0; i < n; i++) this.fly(e, dt / n, f, on); e.decoys.update(dt, e); }
    this.seek(dt, f);
    this.chase(dt, f, on);
    for (const e of this.alive) for (let i = this.balls.length - 1; i >= 0 && e.life > 0; i--) {
      const b = this.balls[i];
      // Both move within a frame: the round is seen from the jet.
      this.ahead.copy(b.from).addScaledVector(e.vel, dt);
      if (this.near(this.ahead, b.at, e.pos) > HIT) continue;
      this.balls.splice(i, 1); this.harm(e, 0.25, on); on('hit', e.pos);
    }
    this.spend();
    for (let i = this.shells.length - 1; i >= 0; i--) {
      const b = this.shells[i]; this.advance(b, dt);
      this.ahead.copy(b.from).addScaledVector(f.vel, dt);
      if (this.near(this.ahead, b.at, f.pos) < 5) { this.shells.splice(i, 1); this.health = Math.max(0, this.health - 0.04); on('struck', f.pos); continue; }
      if (b.age > SHELL || b.at.y < this.ground(b.at.x, b.at.z)) this.shells.splice(i, 1);
    }
    if (this.health <= 0) { this.lose('shot'); return; }
    if ((this.phase as string) === 'lost') return;
    if (this.alive.length) { this.rest = 0; return; }
    // A breath, while the last one falls
    if ((this.rest += dt) < 5) return;
    if (this.mark + 1 >= FIGHTS.length) { this.phase = 'done'; return; }
    this.mark++; this.news = 4; this.rest = 0;
    this.missilesLeft = Math.min(DUEL.missiles, this.missilesLeft + DUEL.more[0]); this.decoys.left = Math.min(DUEL.flares, this.decoys.left + DUEL.more[1]);
    this.health = Math.min(1, this.health + 0.35);
    this.enter(f);
  }

  private lose(why: 'shot' | 'hit') { this.phase = 'lost'; this.why = why; }

  private harm(e: Foe, much: number, on: (what: Event, at: Vector3) => void) {
    if (e.life <= 0) return;
    e.life -= much;
    if (e.life > 0.001) return;
    e.life = 0; e.firing = false; this.downed++; e.roll = this.random() < 0.5 ? -1 : 1; on('kill', e.pos);
    if (this.target === e) { this.target = null; this.lock = 0; }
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
    const far = this.to.length(), seen = far < SIGHT && this.to.dot(nose) > far * Math.cos(CONE);
    this.lock = clamp(this.lock + (seen ? dt / HOLD : -dt * 2.5), 0, 1);
  }

  private readonly want = new Vector3(); private readonly dir = new Vector3(); private readonly lift = new Vector3(); private readonly aside = new Vector3(); private readonly basis = new Matrix4();

  /** One of the others: what it wants, then as much of it as a jet can do */
  private fly(e: Foe, dt: number, f: Flight, on: (what: Event, at: Vector3) => void) {
    if (e.gone) return;
    const v = e.vel.length(), dir = this.dir.copy(e.vel).divideScalar(Math.max(v, 1)), want = this.want;
    if (e.life <= 0) {
      // Out of hand: it rolls, drops its nose and falls to the ground.
      e.falling += dt; e.vel.y -= G * dt * 1.15; e.vel.multiplyScalar(1 - dt * 0.05); e.pos.addScaledVector(e.vel, dt);
      e.up.applyAxisAngle(dir, e.roll * dt * Math.min(3.4, e.falling * 1.6)); this.pose(e, dir);
      if (e.pos.y < this.ground(e.pos.x, e.pos.z) + 2) { e.gone = true; on('wreck', e.pos); }
      return;
    }
    const to = this.aside.copy(f.pos).sub(e.pos), far = to.length(); to.divideScalar(Math.max(far, 1));
    const facing = to.dot(dir), nose = this.step.set(0, 0, -1).applyQuaternion(f.quat), aimedAt = -to.dot(nose);
    const missile = this.missiles.find((m) => m.foe === e && !m.after && m.at.distanceTo(e.pos) < 3200);
    e.weave += dt; e.wait -= dt;
    let pull = e.turn, fast = 262;
    if (missile) {
      // Across the missile's path and down, as hard as it can
      want.copy(dir).addScaledVector(missile.way, -dir.dot(missile.way)); if (want.lengthSq() < 0.02) want.crossVectors(missile.way, UP);
      want.normalize(); want.y -= 0.35; pull = Math.min(8, e.turn + 2.4); fast = 290;
      if (!missile.tried && missile.at.distanceTo(e.pos) < 1500) { missile.tried = true; if (this.random() < e.wary) e.decoys.throw(e); }
    } else if (far < 420 && facing > 0.6) { want.crossVectors(to, UP).normalize().multiplyScalar(this.basis.elements[0] >= 0 ? 1 : -1).addScaledVector(dir, 0.6); pull = 7; }
    else if (far < 2600 && aimedAt > 0.88 && facing < 0.3) {
      // Somebody sits behind it: it turns into them, now higher, now lower.
      want.copy(to); want.y += Math.sin(e.weave * 0.9) * 0.55; fast = 240;
      // Nobody pulls that hard for ever: now and then it lets go for a few seconds, and that is the moment for the gun.
      if (Math.sin(e.weave * 0.5) > 0.35) { want.lerp(dir, 0.8); pull = 1.6; }
    } else {
      // After the player, ahead of them by the way they cover meanwhile
      want.copy(f.pos).addScaledVector(f.vel, clamp(far / 1000, 0, 1.6)).sub(e.pos).normalize();
      fast = far > 3000 ? 300 : 255;
    }
    want.normalize();
    // The ground comes first: seconds ahead of it, not metres
    let low = Infinity;
    for (const t of [0, 2, 4, 6.5]) low = Math.min(low, e.pos.y + Math.min(0, dir.y) * v * t * 0.8 - this.ground(e.pos.x + dir.x * v * t, e.pos.z + dir.z * v * t));
    if (low < 650) { const k = clamp((650 - low) / 350, 0, 1); want.setY(want.y * (1 - k) + k * 0.9).addScaledVector(dir, k * 0.4).normalize(); pull = Math.max(pull, 3 + 4.5 * k); }
    if (e.pos.y > 7500) want.y = Math.min(want.y, -0.1);

    // Bank first, then pull
    const lift = this.lift.copy(want).addScaledVector(dir, -want.dot(dir)), off = Math.acos(clamp(want.dot(dir), -1, 1));
    if (lift.lengthSq() < 1e-6) lift.copy(e.up); lift.normalize().multiplyScalar(Math.min(off * v * 1.5, pull * G));
    lift.addScaledVector(UP, G).addScaledVector(dir, -G * dir.y);
    const need = lift.length() / G; lift.normalize();
    e.up.addScaledVector(dir, -e.up.dot(dir)).normalize();
    const turn = Math.atan2(this.aside.crossVectors(e.up, lift).dot(dir), e.up.dot(lift));
    e.up.applyAxisAngle(dir, clamp(turn, -2.7 * dt, 2.7 * dt));
    const most = Math.min(pull + 1, 9, (v / 140) ** 2 * 3.6);
    e.load += (clamp(need * Math.max(0, Math.cos(turn)), 0, most) - e.load) * Math.min(1, dt * 5);
    e.vel.addScaledVector(e.up, e.load * G * dt).addScaledVector(UP, -G * dt);
    // Hard turns cost speed; the engine brings it back slowly.
    const now = e.vel.length(), next = clamp(now + ((fast - now) * 0.16 - Math.max(0, e.load - 4) ** 2 * 0.5) * dt, 120, 330);
    e.vel.multiplyScalar(next / now); e.pos.addScaledVector(e.vel, dt); dir.copy(e.vel).normalize();
    this.pose(e, dir);
    const floor = this.ground(e.pos.x, e.pos.z) + 3;
    if (e.pos.y < floor) { this.harm(e, 1, on); e.gone = true; on('wreck', e.pos); return; }

    // Its own weapons: a missile only after it has held its nose on the player for a while, and only one at a time in the air
    to.copy(f.pos).sub(e.pos); const range = to.length(), at = to.dot(dir) / Math.max(range, 1);
    e.aimed = at > 0.95 && range > 1100 && range < 4500 ? e.aimed + dt : 0;
    if (e.aimed > e.patience && e.wait <= 0 && !this.missiles.some((m) => !m.foe)) {
      e.wait = 15; e.aimed = 0;
      this.missiles.push({ at: e.pos.clone().addScaledVector(e.up, -1.2), way: dir.clone(), speed: next, age: 0, after: null, foe: null, tried: false, easy: null });
      on('launch', e.pos);
    }
    e.burst = e.burst > 0 ? e.burst - dt : e.burst < 0 ? Math.min(0, e.burst + dt) : at > 0.996 && range < 850 && aimedAt < 0.3 && !missile ? 0.9 : 0;
    if (e.firing && e.burst <= 0) e.burst = -2.6;
    e.firing = e.burst > 0;
    if (e.firing && this.random() < dt * 36) {
      // It leads its target, but not well.
      const t = range / 1000, way = new Vector3().copy(f.pos).addScaledVector(f.vel, t).sub(e.pos).addScaledVector(e.vel, -t).normalize(), stray = () => (this.random() + this.random() - 1) * 0.022;
      if (way.dot(dir) < 0.97) way.copy(dir);
      const move = way.add(new Vector3(stray(), stray(), stray())).normalize().multiplyScalar(1040).add(e.vel), from = e.pos.clone().addScaledVector(dir, 5);
      this.shells.push({ at: from, from: from.clone(), move, age: 0, tracer: true });
    }
  }

  /** Nose a little above the path, wings where the pull is */
  private pose(e: Foe, dir: Vector3) {
    const right = this.aside.crossVectors(dir, e.up).normalize(), up = this.lift.crossVectors(right, dir);
    this.basis.makeBasis(right, up, this.want.copy(dir).negate());
    e.quat.setFromRotationMatrix(this.basis).multiply(TILT.setFromAxisAngle(RIGHT, clamp(e.load * 0.02, 0, 0.16)));
  }

  /** Every missile bends towards its jet, or towards a fresh flare */
  private chase(dt: number, f: Flight, on: (what: Event, at: Vector3) => void) {
    for (let i = this.missiles.length - 1; i >= 0; i--) {
      const m = this.missiles[i], kind = m.foe ? OURS : THEIRS, prey = m.foe ?? f, decoys = m.foe ? m.foe.decoys : this.decoys;
      m.age += dt;
      if (!m.after && m.at.distanceTo(prey.pos) < LURE) {
        const hot = decoys.list.find((a) => a.age < HOT && a.age > 0.1 && a.at.distanceTo(m.at) < LURE);
        if (hot && (m.easy ??= !m.foe || this.random() < FOOLED)) m.after = hot;
      }
      const goal = m.after ? m.after.at : prey.pos, move = m.after ? m.after.way : prey.vel, n = Math.ceil(dt / 0.02), h = dt / n;
      let gone = m.age > kind.life || (!!m.foe && m.foe.life <= 0);
      for (let k = 0; k < n && !gone; k++) {
        const to = this.to.copy(goal).addScaledVector(move, (k + 1) * h - dt).sub(m.at), d = to.length();
        // While the motor burns it gains speed; then the air takes it away, and with it the power to turn.
        if (m.age < kind.burn) m.speed += (kind.fast - m.speed) * Math.min(1, h * 1.3); else m.speed *= 1 - 0.13 * h;
        to.addScaledVector(move, Math.min(d / m.speed, 4) * 0.85).normalize();
        const angle = m.way.angleTo(to);
        // It leaves the jet straight, then turns.
        if (angle > 1e-4 && m.age > 0.25) m.way.lerp(to, Math.min(1, kind.turn * Math.min(1, m.speed / kind.fast + 0.2) * h / angle)).normalize();
        m.at.addScaledVector(m.way, m.speed * h);
        if (d < kind.fuse + m.speed * h * 0.5) {
          gone = true;
          if (m.after) break;
          if (m.foe) this.harm(m.foe, 1, on); else { on('air', m.at); this.missiles.splice(i, 1); this.lose('hit'); return; }
        } else if (m.age > 0.6 && m.at.y < this.ground(m.at.x, m.at.z)) gone = true;
      }
      if (gone) { on('air', m.at); this.missiles.splice(i, 1); }
    }
  }

  hint(f: Flight, desk: boolean) {
    const threat = this.threat(f), e = this.target;
    if (threat) return threat.far > LURE ? 'Raketa uchdi! Yaqinlashsin, tayyor turing' : this.decoys.left ? (desk ? 'Hozir! T ni bosing: tuzoq' : 'Hozir! Tuzoqni bosing') : 'Raketa yaqin! Keskin buriling';
    if (this.behind(f)) return "Orqangizda! Keskin buriling";
    if (this.news) return "Nuqta saqlandi: xato qilsangiz, shu yerdan davom etasiz";
    if (!e) return this.mark + 1 < FIGHTS.length ? 'Urildi! Keyingisi yaqinlashyapti' : 'Osmon toza!';
    const far = e.pos.distanceTo(f.pos);
    if (this.missiles.some((m) => m.foe === e && !m.after)) return 'Uchdi! Tegishini kuting';
    if (this.lock >= 1 && this.missilesLeft && far > 700) return desk ? "Ushlandi! R ni bosing: raketa" : 'Ushlandi! Raketani bosing';
    if (this.onTarget(f)) return desk ? 'Probelni bosib turing: oting' : 'Otishni bosib turing';
    if (far < REACH) return 'Doirachani samolyot ustiga keltiring';
    if (this.lock > 0) return "Burunni unga qaratib turing: raketa nishonni ushlayapti";
    return far > SIGHT ? "Ramka ichidagi samolyotga qarab uching" : 'Strelka tomonga buriling: raqib u yerda';
  }
}
const TILT = new Quaternion(), RIGHT = new Vector3(1, 0, 0);
