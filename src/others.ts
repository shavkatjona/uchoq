import { Vector3 } from 'three';
import { Heard, SOUND } from './heard';

/** Metres from which another jet is as loud as it gets */
const CLOSE = 55;

/**
 * The other jets of a flight as an ear hears them: where they were when the sound left, higher while the two come together, lower once
 * they part, and weaker with the distance. An ear that flies shifts the pitch as well, so two jets that meet head on drop by far more than
 * an octave.
 */
export class Others {
  private readonly ways = new Map<object, Heard>();
  private readonly v = new Vector3();
  /** 0 to 1, and how much higher or lower than its own pitch */
  loud = 0; pitch = 1; far = Infinity;
  /** 1 when it tears past, 0.2 when it flies along: a steady sound drowns in the cockpit's own noise, a sudden one does not */
  rush = 1;
  /** Where it is heard: -1 on the left, 1 on the right, 0 ahead, behind or nobody */
  side = 0;

  clear() { this.ways.clear(); this.loud = 0; this.far = Infinity; }

  listen(t: number, ear: Vector3, moving: Vector3, jets: Iterable<{ pos: Vector3; vel: Vector3 }>, right?: Vector3) {
    this.loud = 0; this.side = 0; this.far = Infinity;
    for (const j of jets) {
      let h = this.ways.get(j);
      if (!h) this.ways.set(j, h = new Heard());
      h.put(t, j.pos, j.vel); h.listen(ear);
      if (h.silent) continue;
      // The roar leaves a jet backwards: one that comes is weaker than one that has gone by.
      const speed = Math.max(j.vel.length(), 30), loud = Math.min(1, CLOSE / Math.max(h.far, 1)) * (0.75 - 0.25 * h.coming / speed);
      if (loud <= this.loud) continue;
      const toward = this.v.copy(h.at).sub(ear).dot(moving) / Math.max(h.far, 1);
      if (right) this.side = this.v.dot(right) / Math.max(h.far, 1);
      this.loud = loud; this.far = h.far; this.rush = Math.min(1, 0.2 + j.vel.distanceTo(moving) / 150); this.pitch = Math.min(3, Math.max(0.3, (SOUND + toward) / (SOUND - Math.min(h.coming, 220))));
    }
    return this;
  }
}
