import { Vector3 } from 'three';

interface Track { at: Vector3[]; sink: Vector3[]; age: number[]; power: number[]; since: number; wide: number }
/** What leaves a wake: a jet with its place, the direction of its roof, its load and its path */
export interface Maker { pos: Vector3; vel: Vector3; load: number }

/** Seconds between two marks, and how long a wake can be felt */
const EVERY = 0.25, LIFE = 32, MARKS = LIFE / EVERY;

/**
 * The stirred air that jets leave behind: two whirls that the wing tips shed. The harder a jet pulls, the stronger they are, and they move
 * away against its lift: for 18 t, 7.5 m between the whirls and 220 m/s that is about 2.6 m/s for each g, by the usual formula for a pair
 * of whirls. They break up within some ten seconds and grow wide and weak after that; how fast, and how hard they shake, is by judgement.
 */
export class Wakes {
  private readonly tracks = new Map<object, Track>();
  private readonly p = new Vector3(); private readonly q = new Vector3();

  clear() { this.tracks.clear(); }

  /**
   * `up`: where the jet's roof points. A big one lays a broad, slow wake: a receiver has to fight through that chop some kilometre to half a
   * kilometre behind the tanker (a NASA F-15 pilot, Fighter Sweep), and feels only its lower edge once he is in his place. Sinking: 100 t,
   * 31 m between the whirls, 172 m/s and the air of 5,000 m give 1.3 m/s by the same formula. Width and strength are by judgement.
   */
  leave(dt: number, by: Maker, up: Vector3, big = false) {
    let w = this.tracks.get(by);
    if (!w) this.tracks.set(by, w = { at: [], sink: [], age: [], power: [], since: EVERY, wide: big ? 13 : 9 });
    for (let i = 0; i < w.at.length; i++) { w.age[i] += dt; w.at[i].addScaledVector(w.sink[i], dt * Math.exp(-w.age[i] / 5)); }
    if ((w.since += dt) < EVERY) return;
    w.since = 0;
    const g = big ? 1.8 : Math.min(Math.abs(by.load), 9) * Math.min(220 / Math.max(by.vel.length(), 70), 2);
    const full = w.at.length >= MARKS, at = full ? w.at.pop()! : new Vector3(), sink = full ? w.sink.pop()! : new Vector3();
    if (full) { w.age.pop(); w.power.pop(); }
    w.at.unshift(at.copy(by.pos)); w.sink.unshift(sink.copy(up).multiplyScalar(big ? -1.3 : -2.6 * Math.sign(by.load) * g)); w.age.unshift(0); w.power.unshift(g);
  }

  /** How strongly the air is stirred where `who` flies, 0 to 1. Its own wake counts once it has come round to it again. */
  felt(who: { pos: Vector3 }) {
    let most = 0;
    for (const [by, w] of this.tracks) for (let i = by === who ? 20 : 0; i + 1 < w.at.length; i++) {
      const a = w.at[i], age = w.age[i];
      if (age > LIFE) break;
      // A jet covers up to 100 m between two marks.
      if (a.distanceToSquared(who.pos) > 160 ** 2) continue;
      const line = this.q.copy(w.at[i + 1]).sub(a), to = this.p.copy(who.pos).sub(a), k = Math.min(1, Math.max(0, to.dot(line) / Math.max(line.lengthSq(), 1)));
      const wide = w.wide + age * 0.9, far = to.addScaledVector(line, -k).length() / wide;
      if (far < 1) most = Math.max(most, (1 - far * far) * Math.min(1, 0.25 + w.power[i] * 0.16) * Math.exp(-age / 12));
    }
    return most;
  }
}
