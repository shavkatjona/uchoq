import { Quaternion, Vector3 } from 'three';
import { Flight, clamp } from './sim/flight';
import { RUNWAY, groundHeight } from './sim/terrain-height';
import { wobble } from './sim/pilot';
import { SUN_DIR } from './world/air';

// The film of a flight: what the jet did is written down while it flies, the best pieces are picked afterwards,
// and cameras are put beside the way. Nothing here draws; main.ts shows the film and movie.ts turns it into a file.

/** Everything the picture and the sound need to know about the jet at one moment */
function pack(f: Flight): number[] {
  const { pos: p, vel: v, quat: q, surfaces: s, controls: c } = f;
  return [p.x, p.y, p.z, v.x, v.y, v.z, q.x, q.y, q.z, q.w, f.gear, f.flaps, f.airbrake, f.rpm, f.fuel, f.strut, f.alpha, f.load, f.mach, f.density, f.indicated, f.power,
    f.spool[0], f.spool[1], s.flap, s.aileron, s.elevator, s.rudder, s.slat, f.stores, Number(f.onGround), Number(f.starting), Number(c.gearDown), Number(c.brake)];
}
function unpack(f: Flight, a: ArrayLike<number>) {
  let i = 0; const n = () => a[i++];
  f.pos.set(n(), n(), n()); f.vel.set(n(), n(), n()); f.quat.set(n(), n(), n(), n()).normalize();
  f.gear = n(); f.flaps = n(); f.airbrake = n(); f.rpm = n(); f.fuel = n(); f.strut = n(); f.alpha = n(); f.load = n(); f.mach = n(); f.density = n(); f.indicated = n(); f.power = n();
  f.spool = [n(), n()]; f.surfaces = { flap: n(), aileron: n(), elevator: n(), rudder: n(), slat: n() }; f.stores = n();
  f.onGround = n() > 0.5; f.starting = n() > 0.5; f.controls.gearDown = n() > 0.5; f.controls.brake = n() > 0.5;
}
const WIDE = 34, STEP = 1 / 30, MOST = 20 * 60 * 30;
/** Places of the yes-or-no values: they are not blended */
const SWITCHES = 30;

export type Note = { t: number; kind: 'touch'; hard: number } | { t: number; kind: 'speak'; from: number; length: number; clear?: boolean };

export class Tape {
  count = 0;
  notes: Note[] = [];
  private data = new Float32Array(WIDE * 1800);
  private time = new Float32Array(1800);
  private readonly row = new Float32Array(WIDE);
  private readonly a = new Quaternion(); private readonly b = new Quaternion();

  clear() { this.count = 0; this.notes = []; }
  get from() { return this.count ? this.time[0] : 0; }
  get to() { return this.count ? this.time[this.count - 1] : 0; }

  push(t: number, f: Flight) {
    if (this.count && t - this.to < STEP - 0.004) return;
    if (this.count === MOST) {
      // The first minutes of a very long flight are forgotten.
      const half = MOST / 2; this.data.copyWithin(0, half * WIDE); this.time.copyWithin(0, half); this.count = half;
      this.notes = this.notes.filter((n) => n.t > this.from);
    }
    if (this.count === this.time.length) {
      const d = new Float32Array(this.data.length * 2), s = new Float32Array(this.time.length * 2);
      d.set(this.data); s.set(this.time); this.data = d; this.time = s;
    }
    this.data.set(pack(f), this.count * WIDE); this.time[this.count++] = t;
  }

  /** The last moment written down before t */
  private find(t: number) {
    let lo = 0, hi = this.count - 1;
    while (hi - lo > 1) { const m = (lo + hi) >> 1; if (this.time[m] <= t) lo = m; else hi = m; }
    return lo;
  }

  /** Where the jet was: a smooth curve through the places written down */
  at(t: number, out: Vector3, speed?: Vector3) {
    const i = this.find(clamp(t, this.from, this.to)), j = Math.min(i + 1, this.count - 1), d = this.data, h = Math.max(this.time[j] - this.time[i], 1e-4), k = clamp((t - this.time[i]) / h, 0, 1);
    const k2 = k * k, k3 = k2 * k, a = 2 * k3 - 3 * k2 + 1, b = (k3 - 2 * k2 + k) * h, c = 3 * k2 - 2 * k3, e = (k3 - k2) * h, p = i * WIDE, q = j * WIDE;
    const one = (n: number) => a * d[p + n] + b * d[p + n + 3] + c * d[q + n] + e * d[q + n + 3];
    out.set(one(0), one(1), one(2));
    speed?.set(d[p + 3] + (d[q + 3] - d[p + 3]) * k, d[p + 4] + (d[q + 4] - d[p + 4]) * k, d[p + 5] + (d[q + 5] - d[p + 5]) * k);
    return out;
  }

  /** Puts the jet into the state of that moment. */
  put(t: number, f: Flight) {
    const i = this.find(clamp(t, this.from, this.to)), j = Math.min(i + 1, this.count - 1), d = this.data, k = clamp((t - this.time[i]) / Math.max(this.time[j] - this.time[i], 1e-4), 0, 1), r = this.row, p = i * WIDE, q = j * WIDE;
    for (let n = 0; n < WIDE; n++) r[n] = n < SWITCHES ? d[p + n] + (d[q + n] - d[p + n]) * k : d[(k < 0.5 ? p : q) + n];
    unpack(f, r);
    f.quat.copy(this.a.fromArray(d, p + 6).slerp(this.b.fromArray(d, q + 6), k));
    this.at(t, f.pos);
  }

  /** One value over time, for the choice of the best pieces */
  value(i: number, what: 'load' | 'ground' | 'gear') { return this.data[i * WIDE + (what === 'load' ? 17 : what === 'ground' ? 30 : 10)]; }
  moment(i: number) { return this.time[i]; }
}

/** Remembers the jet exactly and gives it back after the film. */
export function hold(f: Flight) { const a = pack(f); return () => unpack(f, a); }

export type Eye = 'beside' | 'gate' | 'touch' | 'tail' | 'front' | 'pass' | 'chase' | 'round' | 'roll' | /** Against a low sun */ 'sun';
export interface Shot { from: number; to: number; rate: number; eye: Eye; /** Same number, same camera: no cut between them */ take: number }

/** Picks the pieces: the lift-off, the hardest turns and lowest passes, and the landing with its touchdown in slow motion. */
export function cut(r: Tape): Shot[] {
  const shots: Shot[] = [], { from, to } = r;
  let take = 0;
  const add = (eye: Eye, a: number, b: number, rate = 1, same = false) => { a = Math.max(a, from); b = Math.min(b, to); if (b - a > (same ? 0.05 : 1.2)) shots.push({ from: a, to: b, rate, eye, take: same ? take : ++take }); };
  // Times of the lift-off and of the last touchdown
  let up = -1, down = -1;
  for (let i = 1; i < r.count; i++) {
    const was = r.value(i - 1, 'ground') > 0.5, is = r.value(i, 'ground') > 0.5;
    if (was && !is && up < 0) up = r.moment(i);
    if (!was && is) down = r.moment(i);
  }
  // A bounce belongs to the landing; a jet that flew on afterwards has not landed.
  if (down >= 0 && r.value(r.count - 1, 'ground') < 0.5) down = -1;
  if (down >= 0) for (const n of r.notes) if (n.kind === 'touch' && down - n.t > 0 && down - n.t < 6) { down = n.t; break; }
  if (up >= 0 && down >= 0 && down < up) up = -1;

  if (up >= 0) { add('roll', up - 7.5, up - 3); add('touch', up - 3, up + 3); add('beside', up + 3, up + 8); }
  const begin = up >= 0 ? up + 9 : from + 0.5, end = down >= 0 ? down - 16 : to - 0.2, LONG = 6;
  // Each stretch of six seconds gets a mark: how hard it was flown, and how low and fast.
  const best: { t: number; mark: number }[] = [], p = new Vector3(), v = new Vector3();
  for (let t = begin; t + LONG <= end; t += 1) {
    let mark = 0;
    for (let k = 0; k <= LONG; k++) {
      r.at(t + k, p, v);
      let i = Math.round((t + k - from) / Math.max(to - from, 1e-3) * (r.count - 1)); i = clamp(i, 0, r.count - 1);
      const low = clamp(1 - (p.y - groundHeight(p.x, p.z)) / 300, 0, 1) * clamp(v.length() / 250, 0, 1);
      mark += Math.abs(r.value(i, 'load') - 1) + 2.5 * low * (k > 0 ? 1 : 0.5);
    }
    best.push({ t, mark });
  }
  best.sort((a, b) => b.mark - a.mark);
  const chosen: number[] = [], many = down < 0 ? 5 : up >= 0 ? 3 : 1;
  for (const b of best) { if (chosen.length >= many) break; if (chosen.every((t) => Math.abs(t - b.t) >= LONG + 1)) chosen.push(b.t); }
  const eyes: Eye[] = down < 0 ? ['pass', 'beside', 'chase', 'pass', 'tail'] : up >= 0 ? ['pass', 'chase', 'tail'] : ['chase'];
  // With the sun near the hills the jet passes before it once.
  if (SUN_DIR.y < 0.3) { const i = eyes.indexOf('chase'); if (i >= 0) eyes[i] = 'sun'; }
  chosen.sort((a, b) => a - b).forEach((t, i) => { const pass = eyes[i] === 'pass'; add(eyes[i], t + (pass ? 1 : 0), t + LONG - (pass ? 1 : 0)); });
  if (down >= 0) {
    add('beside', down - 15, down - 9);
    add('gate', down - 9, down - 3.4);
    add('touch', down - 3.4, down - 0.35); add('touch', down - 0.35, down + 0.75, 0.35, true); add('touch', down + 0.75, down + 3, 1, true);
    add('tail', down + 3, down + 7.5);
    add('front', down + 7.5, Math.min(to, down + 14));
    if (to > down + 19) add('round', to - 4.5, to);
  }
  // A flight too short or too even for all this is simply shown.
  if (!shots.length) add('beside', from, Math.min(to, from + 8));
  return shots;
}

export const lengthOf = (shots: Shot[]) => shots.reduce((n, s) => n + (s.to - s.from) / s.rate, 0);

/** From a second of the film to the shot and the moment of the flight */
export function find(shots: Shot[], at: number) {
  for (const shot of shots) { const n = (shot.to - shot.from) / shot.rate; if (at < n || shot === shots[shots.length - 1]) return { shot, t: Math.min(shot.from + at * shot.rate, shot.to) }; at -= n; }
  throw new Error('empty film');
}

export interface Pose { pos: Vector3; look: Vector3; up: Vector3; fov: number }

/** The cameraman: the same moment always gives the same picture, so the film can be shown, wound back and written to a file. */
export function createCameras(r: Tape) {
  const p = new Vector3(), q = new Vector3(), way = new Vector3(), side = new Vector3(), v = new Vector3(), up = new Vector3(0, 1, 0);
  const posts = new Map<string, Vector3>();
  /** Level direction of flight, without the small swings */
  const course = (t: number, out: Vector3) => {
    r.at(t + 0.7, out).sub(r.at(t - 0.7, v)).setY(0);
    if (out.length() < 0.8) { r.at(r.to, out).sub(r.at(Math.max(r.from, r.to - 25), v)).setY(0); if (out.length() < 0.8) out.set(0, 0, -1); }
    return out.normalize();
  };
  /** To the right of the way, or to the left: where the sun shines on the jet */
  const sunny = (t: number) => { side.crossVectors(course(t, way), up); if (side.dot(SUN_DIR) < 0) side.negate(); return side; };

  /** A place beside the way where the camera stands for a whole take */
  function post(s: Shot, all: Shot[]) {
    const same = all.filter((x) => x.take === s.take), a = same[0].from, b = same[same.length - 1].to, key = `${s.take}${s.eye}`;
    let at = posts.get(key);
    if (at) return at;
    at = new Vector3();
    const [share, off, high] = s.eye === 'touch' ? [0.68, 40, 1.7] : s.eye === 'gate' ? [0.8, 24, 1.8] : s.eye === 'front' ? [1, 13, 1.7] : [0.55, 42, 0];
    const t = a + (b - a) * share;
    sunny(t); r.at(t, at);
    if (s.eye === 'front') at.addScaledVector(way, 75);
    at.addScaledVector(side, off);
    // Not on top of a slope lamp or a distance board
    if (Math.abs(at.x) < 60 && high) for (const z of [RUNWAY.aimZ, -RUNWAY.aimZ, ...Array.from({ length: 8 }, (_, i) => RUNWAY.halfLength - (i + 1) * 305)]) if (Math.abs(at.z - z) < 14) { at.z = z + 14; break; }
    at.y = high ? groundHeight(at.x, at.z) + high : at.y - 5;
    // Never inside a hill, nor behind one
    let floor = groundHeight(at.x, at.z) + (high || 5);
    for (let k = 0; k <= 4; k++) { r.at(a + (b - a) * k / 4, p); for (let m = 0.2; m < 0.9; m += 0.2) { q.lerpVectors(at, p, m); const g = groundHeight(q.x, q.z) + 2; if (q.y < g) floor = Math.max(floor, at.y + (g - q.y) / (1 - m)); } }
    at.y = Math.max(at.y, Math.min(floor, at.y + 250));
    posts.set(key, at);
    return at;
  }

  /** `aspect`: width by height of the picture. `f` already stands at the moment t. */
  return function pose(shots: Shot[], s: Shot, t: number, aspect: number, f: Flight, out: Pose) {
    const same = shots.filter((x) => x.take === s.take), a = same[0].from, b = same[same.length - 1].to, k = clamp((t - a) / (b - a), 0, 1);
    p.copy(f.pos); out.up.set(0, 1, 0); out.look.copy(p);
    // Metres across that the picture holds where the jet is
    let across = 27, most = 55, low = 2;
    if (s.eye === 'gate' || s.eye === 'touch' || s.eye === 'front' || s.eye === 'pass') {
      out.pos.copy(post(s, shots)); across = s.eye === 'touch' ? 25 : 29;
      if (s.eye === 'front') most = 40;
    } else if (s.eye === 'tail') {
      out.pos.set(3.4, 5.4, 12.5).applyQuaternion(f.quat).add(p); out.look.set(-0.6, 0.6, -10).applyQuaternion(f.quat).add(p);
      out.up.set(0, 1, 0).applyQuaternion(f.quat); across = 0; low = 0.6;
    } else if (s.eye === 'chase') {
      course(t, way); out.pos.copy(p).addScaledVector(way, -29).setY(p.y + 6.5); out.look.addScaledVector(way, 14); across = 0;
      out.up.lerp(q.set(0, 1, 0).applyQuaternion(f.quat), 0.3).normalize();
    } else if (s.eye === 'sun') {
      // The jet draws across the sun, dark against it.
      out.pos.copy(p).addScaledVector(q.copy(SUN_DIR).applyAxisAngle(up, (k - 0.5) * 0.4), -48); across = 34;
    } else if (s.eye === 'round') {
      const turn = 2.2 + k * 0.5; course(t, way); q.copy(way).applyAxisAngle(up, turn); out.pos.copy(p).addScaledVector(q, -27).setY(p.y + 1.6); across = 30;
    } else {
      // Another jet flies along and lets this one draw ahead, or a car drives beside the roll.
      sunny(t); const roll = s.eye === 'roll', off = aspect < 1 ? 1.7 : 1;
      out.pos.copy(p).addScaledVector(side, (roll ? 17 : 23) * off).addScaledVector(way, roll ? 17 - 9 * k : 21 - 30 * k).setY(p.y + (roll ? 0.4 : 3.2 - 2 * k)); across = roll ? 23 : 28;
    }
    out.pos.y = Math.max(out.pos.y, groundHeight(out.pos.x, out.pos.z) + low);
    const far = Math.max(out.pos.distanceTo(p), 1);
    // Upright the jet may fill more of the width, or it would be lost in the sky.
    out.fov = across ? clamp(2 * Math.atan(across * (aspect < 1 ? 0.86 : 1) / aspect / 2 / far) * 180 / Math.PI, 4.5, aspect < 1 ? 74 : most) : aspect < 1 ? 74 : 52;
    // Held by hand
    const shake = far * Math.tan(out.fov * Math.PI / 360) * 0.012;
    out.look.x += wobble(t * 1.3, 5) * shake; out.look.y += wobble(t * 1.1, 6) * shake;
    return out;
  };
}
