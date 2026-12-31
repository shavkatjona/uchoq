import { clamp, type Flight } from './flight';

/**
 * Easy flying: the stick says where to go, not how the wings should roll. To the side: the jet banks and comes round by itself.
 * Up and down: its path rises or sinks. Let go, and it levels its wings and keeps its path. It works the same stick as the player's.
 */
export class Assist {
  /** The path to be kept, in radians above the horizon; null while the hand decides */
  private path: number | null = null;
  private trim = 0;
  reset() { this.path = null; this.trim = 0; }

  /** `x`, `y`: the hand, -1 to 1, right and pull. `save`: pulls away from the ground by itself */
  fly(f: Flight, x: number, y: number, dt: number, save = true) {
    const c = f.controls, { bank } = f.attitude(), V = Math.max(f.speed, 30), now = Math.asin(clamp(f.vel.y / V, -1, 1)), quick = clamp((f.indicated - 60) / 90, 0, 1);
    const danger = save && f.pullUp && !c.gearDown;
    const tilt = danger ? 0 : clamp(x, -1, 1) * (0.42 + 0.72 * quick);
    c.roll = clamp((tilt - bank) * 1.5 - f.rates.roll * 0.22, -1, 1);
    const want = danger ? 0.5 : Math.abs(y) > 0.04 ? null : (this.path ??= Math.abs(now) < 0.05 && !c.gearDown ? 0 : now);
    if (want === null || danger) this.path = null;
    // With the hand on the stick the path bends as fast as it asks, but never over the top.
    const top = 0.95, room = y > 0 ? clamp((top - now) * 3, 0, 1) : clamp((top + now) * 3, 0, 1), turn = want === null ? y * Math.abs(y) ** 0.4 * (0.10 + 0.20 * quick) * room : clamp((want - now) * 1.4, -0.12, danger ? 0.45 : 0.16);
    // What the wing must carry: the turn of the path, and the weight, more of it in a bank.
    const g = 9.81, need = (V * turn / g + Math.cos(now)) / Math.max(Math.cos(bank), 0.35), miss = need - f.load;
    this.trim = clamp(this.trim + miss * dt * 0.35, -0.5, 0.7);
    const slow = f.alpha > f.spec.maxAlpha - 0.10 || f.stalling;
    c.pitch = clamp(miss * 0.22 + this.trim - f.rates.pitch * 0.3, -1, slow ? 0.1 : 1);
  }
}
