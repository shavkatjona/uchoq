import { Vector3 } from 'three';

export const SOUND = 340;
/**
 * Sound needs time: a jet that passes 300 m away is heard where it was a second ago. Keeps the last seconds of its way and finds
 * the moment whose sound arrives now. A jet that outruns its own sound is not heard at all until it has passed.
 */
export class Heard {
  private readonly way: { t: number; pos: Vector3; vel: Vector3 }[] = [];
  private readonly v = new Vector3();
  /** The place it is heard from */
  readonly at = new Vector3();
  /** Metres to where it is heard, and how fast it came nearer then, in m/s */
  far = 0; coming = 0; silent = false;
  /** True for one call when the sound of a jet faster than sound arrives */
  boom = false;

  forget() { this.way.length = 0; this.silent = false; this.boom = false; }

  put(t: number, pos: Vector3, vel: Vector3) {
    const { way } = this, last = way[way.length - 1];
    if (last && (t < last.t || t - last.t > 0.6 || last.pos.distanceTo(pos) > 400)) this.forget();
    else if (last && t === last.t) return;
    const old = way.length && t - way[0].t > 6 ? way.shift()! : { t, pos: new Vector3(), vel: new Vector3() };
    old.t = t; old.pos.copy(pos); old.vel.copy(vel); way.push(old);
  }

  listen(ear: Vector3) {
    const { way, v } = this, now = way[way.length - 1], was = this.silent; this.boom = false;
    if (!now) return this;
    const early = (i: number) => way[i].pos.distanceTo(ear) - SOUND * (now.t - way[i].t);
    let i = way.length - 1, g = early(i), k = 0;
    while (i > 0 && g > 0) { const next = early(i - 1); if (next <= 0) k = g / (g - next); g = next; i--; }
    // Nothing on record is old enough: a new flight is heard from its first moment, a jet faster than sound not yet.
    const fast = now.vel.length() > SOUND, a = way[i], b = way[Math.min(i + 1, way.length - 1)];
    this.silent = g > 0 && fast; if (this.silent) return this;
    v.lerpVectors(a.pos, b.pos, 1 - k); this.at.copy(v); this.far = v.distanceTo(ear); v.sub(ear).negate();
    this.coming = v.dot(b.vel) / Math.max(this.far, 1);
    this.boom = was && fast && way.length > 20;
    return this;
  }
}
