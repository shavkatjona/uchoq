import { AB_GATE, clamp } from '../sim/flight';

/**
 * What the thumb means by its place on the round pad (-1 to 1 each way, inside a circle).
 * A thumb never pulls quite straight: a little aside while pulling hard is no order to roll, and the other way round.
 * And a circle has no corners: pushed all the way out aslant, both come out in full, as with a real stick or with two keys.
 */
export function meant(x: number, y: number) {
  const a = Math.abs(x), b = Math.abs(y), far = Math.hypot(a, b), most = Math.max(a, b);
  if (most < 1e-4) return { x: 0, y: 0 };
  const k = far / most, sx = Math.min(a * k, 1), sy = Math.min(b * k, 1);
  const free = (v: number, other: number, share: number) => { const dead = share * other; return Math.max(0, v - dead) / (1 - dead); };
  return { x: Math.sign(x) * free(sx, sy, 0.2), y: Math.sign(y) * free(sy, sx, 0.14) };
}

/** The lever rests against a stop before the burner, and again on the way back: it takes a little more of the thumb to get past. */
export function gated(now: number, to: number) {
  if (now <= AB_GATE) return to > AB_GATE && to < AB_GATE + 0.035 ? AB_GATE : clamp(to, 0, 1);
  return to <= AB_GATE && to > AB_GATE - 0.05 ? AB_GATE + 0.004 : clamp(to, 0, 1);
}

/** Where a key has moved the stick to after `dt` more: `to` is -1, 0 or 1. In slowly, out quickly, and out first when the opposite key is pressed. */
export function keyed(now: number, to: number, pace: number, dt: number) {
  return now + (to - now) * (1 - Math.exp(-dt * (to && to * now > -0.02 ? pace : 9)));
}
